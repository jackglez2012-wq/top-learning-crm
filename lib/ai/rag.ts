/**
 * RAG mínimo sobre KnowledgeChunk: chunking por párrafos, búsqueda por
 * coincidencia de palabras y, cuando hay embeddings, similitud coseno.
 * Funciona igual sin IA (fallback determinista por palabras clave).
 */
import { prisma } from '@/lib/db'
import { getAiProvider } from '@/lib/ai/provider'
import { safeJson } from '@/lib/utils'

export interface KnowledgeHit {
  id: string
  articleId: string
  articleTitle: string
  articleSlug: string
  chunkIndex: number
  content: string
  score: number
}

export function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2)
}

/** Hash FNV-1a determinista: sirve de checksum y de clave de idempotencia. */
export function hashText(value: string): string {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16)
}

/** Divide el Markdown en bloques de ~800 chars respetando párrafos. */
export function chunkText(markdown: string, maxChars = 800): string[] {
  const paragraphs = markdown
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)

  const chunks: string[] = []
  let current = ''
  for (const paragraph of paragraphs) {
    if (paragraph.length > maxChars) {
      if (current) chunks.push(current)
      current = ''
      for (let offset = 0; offset < paragraph.length; offset += maxChars) {
        chunks.push(paragraph.slice(offset, offset + maxChars))
      }
      continue
    }
    if (!current) {
      current = paragraph
    } else if (current.length + 2 + paragraph.length <= maxChars) {
      current += `\n\n${paragraph}`
    } else {
      chunks.push(current)
      current = paragraph
    }
  }
  if (current) chunks.push(current)
  return chunks.filter(Boolean)
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0
  let dot = 0
  let normA = 0
  let normB = 0
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index]
    normA += a[index] * a[index]
    normB += b[index] * b[index]
  }
  if (normA === 0 || normB === 0) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

function keywordScore(terms: string[], text: string): number {
  if (terms.length === 0) return 0
  const words = new Set(tokenize(text))
  const matches = terms.reduce((total, term) => total + (words.has(term) ? 1 : 0), 0)
  return matches / terms.length
}

function parseEmbedding(value: string): number[] {
  return safeJson<number[]>(value, [])
}

/** Indexa un artículo. Reindexa solo si el contenido cambió. Devuelve # de chunks. */
export async function indexArticle(articleId: string, workspaceId: string): Promise<number> {
  const article = await prisma.article.findFirst({
    where: { id: articleId, workspaceId },
    select: { id: true, body: true },
  })
  if (!article) return 0

  const chunks = chunkText(article.body)
  if (chunks.length === 0) {
    await prisma.knowledgeChunk.deleteMany({ where: { workspaceId, articleId } })
    return 0
  }

  const checksums = chunks.map(hashText)
  const existing = await prisma.knowledgeChunk.findMany({
    where: { workspaceId, articleId },
    orderBy: { chunkIndex: 'asc' },
    select: { chunkIndex: true, content: true, checksum: true },
  })
  const unchanged =
    existing.length === chunks.length &&
    existing.every((row, index) => row.chunkIndex === index && row.content === chunks[index] && row.checksum === checksums[index])
  if (unchanged) return chunks.length

  const setting = await prisma.aiSetting.findUnique({ where: { workspaceId } })
  const provider = getAiProvider(setting)
  const embeddings: number[][] = []
  if (provider.embed) {
    for (const chunk of chunks) {
      try {
        embeddings.push(await provider.embed(chunk))
      } catch {
        embeddings.push([])
      }
    }
  }

  await prisma.knowledgeChunk.deleteMany({ where: { workspaceId, articleId } })
  await prisma.knowledgeChunk.createMany({
    data: chunks.map((content, index) => ({
      workspaceId,
      articleId,
      chunkIndex: index,
      content,
      embedding: JSON.stringify(embeddings[index] ?? []),
      dims: embeddings[index]?.length ?? 0,
      checksum: checksums[index],
    })),
  })
  return chunks.length
}

/** Busca los chunks más relevantes. Sin embeddings usa solo coincidencia de palabras. */
export async function searchKnowledge(workspaceId: string, query: string, limit = 5): Promise<KnowledgeHit[]> {
  const terms = Array.from(new Set(tokenize(query)))
  if (terms.length === 0) return []

  const rows = await prisma.knowledgeChunk.findMany({
    where: { workspaceId, article: { status: 'PUBLISHED' } },
    select: {
      id: true,
      articleId: true,
      chunkIndex: true,
      content: true,
      embedding: true,
      article: { select: { title: true, slug: true } },
    },
  })
  if (rows.length === 0) return []

  const vectors = rows.map((row) => parseEmbedding(row.embedding))
  const hasEmbeddings = vectors.some((vector) => vector.length > 0)
  let queryEmbedding: number[] = []
  if (hasEmbeddings) {
    const setting = await prisma.aiSetting.findUnique({ where: { workspaceId } })
    const provider = getAiProvider(setting)
    if (provider.embed) {
      try {
        queryEmbedding = await provider.embed(query)
      } catch {
        queryEmbedding = []
      }
    }
  }
  const useCosine = hasEmbeddings && queryEmbedding.length > 0

  return rows
    .map((row, index) => {
      const words = keywordScore(terms, row.content)
      const cosine = useCosine ? cosineSimilarity(queryEmbedding, vectors[index]) : 0
      return {
        id: row.id,
        articleId: row.articleId,
        articleTitle: row.article.title,
        articleSlug: row.article.slug,
        chunkIndex: row.chunkIndex,
        content: row.content,
        score: Math.round((useCosine ? cosine + words * 0.05 : words) * 10000) / 10000,
      }
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(Math.max(limit, 1), 20))
}
