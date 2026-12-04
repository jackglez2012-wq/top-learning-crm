/** Lógica de negocio del centro de ayuda (artículos, colecciones y vista pública). */
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { enqueueJob } from '@/lib/jobs/enqueue'
import { HttpError } from '@/lib/api'
import { ARTICLE_STATUSES } from '@/lib/constants'
import { slugify } from '@/lib/utils'
import { hashText } from '@/lib/ai/rag'

export const articleCreateSchema = z.object({
  title: z.string().trim().min(2).max(200),
  body: z.string().min(1, 'El contenido no puede estar vacío'),
  excerpt: z.string().trim().max(500).nullish(),
  collectionId: z.string().nullish(),
  locale: z.string().trim().min(2).max(10).default('es'),
  status: z.enum(ARTICLE_STATUSES).default('DRAFT'),
  slug: z.string().trim().max(200).nullish(),
})
export type ArticleInput = z.infer<typeof articleCreateSchema>
export const articleUpdateSchema = articleCreateSchema.partial()

export const collectionCreateSchema = z.object({
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(500).nullish(),
  parentId: z.string().nullish(),
  slug: z.string().trim().max(200).nullish(),
  position: z.number().int().min(0).max(10000).default(0),
})
export type CollectionInput = z.infer<typeof collectionCreateSchema>
export const collectionUpdateSchema = collectionCreateSchema.partial()

export interface ArticleFilters {
  status?: string
  q?: string
  collectionId?: string
  locale?: string
}

export interface ArticleView {
  id: string
  title: string
  slug: string
  excerpt: string | null
  body: string
  status: string
  locale: string
  collectionId: string | null
  collectionName: string | null
  publishedAt: string | null
  updatedAt: string
  views: number
}

export interface CollectionView {
  id: string
  name: string
  slug: string
  description: string | null
  parentId: string | null
  position: number
  articleCount: number
  updatedAt: string
}

interface ArticleRow {
  id: string
  title: string
  slug: string
  excerpt: string | null
  body: string
  status: string
  locale: string
  collectionId: string | null
  publishedAt: Date | null
  updatedAt: Date
  views: number
  collection?: { name: string } | null
}

interface CollectionRow {
  id: string
  name: string
  slug: string
  description: string | null
  parentId: string | null
  position: number
  updatedAt: Date
  _count?: { articles: number }
}

export function toArticleView(article: ArticleRow): ArticleView {
  return {
    id: article.id,
    title: article.title,
    slug: article.slug,
    excerpt: article.excerpt,
    body: article.body,
    status: article.status,
    locale: article.locale,
    collectionId: article.collectionId,
    collectionName: article.collection?.name ?? null,
    publishedAt: article.publishedAt ? article.publishedAt.toISOString() : null,
    updatedAt: article.updatedAt.toISOString(),
    views: article.views,
  }
}

export function toCollectionView(collection: CollectionRow): CollectionView {
  return {
    id: collection.id,
    name: collection.name,
    slug: collection.slug,
    description: collection.description,
    parentId: collection.parentId,
    position: collection.position,
    articleCount: collection._count?.articles ?? 0,
    updatedAt: collection.updatedAt.toISOString(),
  }
}

async function uniqueArticleSlug(workspaceId: string, desired: string, locale: string, excludeId?: string): Promise<string> {
  const base = slugify(desired) || 'articulo'
  let candidate = base
  let counter = 2
  while (true) {
    const found = await prisma.article.findFirst({
      where: {
        workspaceId,
        locale,
        slug: candidate,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    })
    if (!found) return candidate
    candidate = `${base}-${counter}`
    counter += 1
  }
}

async function uniqueCollectionSlug(workspaceId: string, desired: string, excludeId?: string): Promise<string> {
  const base = slugify(desired) || 'coleccion'
  let candidate = base
  let counter = 2
  while (true) {
    const found = await prisma.collection.findFirst({
      where: {
        workspaceId,
        slug: candidate,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    })
    if (!found) return candidate
    candidate = `${base}-${counter}`
    counter += 1
  }
}

async function assertCollection(workspaceId: string, collectionId: string | null | undefined): Promise<void> {
  if (!collectionId) return
  const collection = await prisma.collection.findFirst({
    where: { id: collectionId, workspaceId },
    select: { id: true },
  })
  if (!collection) throw new HttpError(400, 'La colección indicada no existe', 'INVALID_COLLECTION')
}

function publishedAtFor(status: string, previous?: Date | null): Date | null {
  if (status !== 'PUBLISHED') return previous ?? null
  return previous ?? new Date()
}

async function queueIndex(workspaceId: string, articleId: string, body: string): Promise<void> {
  await enqueueJob({
    workspaceId,
    kind: 'INDEX_ARTICLE',
    payload: { articleId },
    idempotencyKey: `index:${articleId}:${hashText(body)}`,
  })
}

export async function listArticles(workspaceId: string, filters: ArticleFilters = {}) {
  return prisma.article.findMany({
    where: {
      workspaceId,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.collectionId ? { collectionId: filters.collectionId } : {}),
      ...(filters.locale ? { locale: filters.locale } : {}),
      ...(filters.q
        ? {
            OR: [
              { title: { contains: filters.q } },
              { excerpt: { contains: filters.q } },
              { body: { contains: filters.q } },
            ],
          }
        : {}),
    },
    include: {
      collection: { select: { id: true, name: true } },
      author: { select: { id: true, name: true } },
    },
    orderBy: { updatedAt: 'desc' },
  })
}

export async function getArticle(workspaceId: string, id: string) {
  return prisma.article.findFirst({
    where: { id, workspaceId },
    include: { collection: { select: { id: true, name: true } } },
  })
}

export async function createArticle(workspaceId: string, authorId: string, input: ArticleInput) {
  await assertCollection(workspaceId, input.collectionId)
  const slug = input.slug ? await uniqueArticleSlug(workspaceId, input.slug, input.locale) : await uniqueArticleSlug(workspaceId, input.title, input.locale)
  const article = await prisma.article.create({
    data: {
      workspaceId,
      authorId,
      title: input.title,
      slug,
      body: input.body,
      excerpt: input.excerpt ?? null,
      collectionId: input.collectionId ?? null,
      locale: input.locale,
      status: input.status,
      publishedAt: publishedAtFor(input.status),
    },
  })
  await queueIndex(workspaceId, article.id, article.body)
  return article
}

export async function updateArticle(workspaceId: string, id: string, input: Partial<ArticleInput>) {
  const existing = await prisma.article.findFirst({ where: { id, workspaceId } })
  if (!existing) throw new HttpError(404, 'Artículo no encontrado', 'NOT_FOUND')
  await assertCollection(workspaceId, input.collectionId ?? existing.collectionId)

  const nextStatus = input.status ?? existing.status
  const slug = input.slug
    ? await uniqueArticleSlug(workspaceId, input.slug, input.locale ?? existing.locale, id)
    : existing.slug

  const article = await prisma.article.update({
    where: { id },
    data: {
      title: input.title ?? existing.title,
      slug,
      body: input.body ?? existing.body,
      excerpt: input.excerpt === undefined ? existing.excerpt : input.excerpt,
      collectionId: input.collectionId === undefined ? existing.collectionId : input.collectionId,
      locale: input.locale ?? existing.locale,
      status: nextStatus,
      publishedAt: publishedAtFor(nextStatus, existing.publishedAt),
    },
  })
  await queueIndex(workspaceId, article.id, article.body)
  return article
}

export async function deleteArticle(workspaceId: string, id: string): Promise<void> {
  const existing = await prisma.article.findFirst({ where: { id, workspaceId }, select: { id: true } })
  if (!existing) throw new HttpError(404, 'Artículo no encontrado', 'NOT_FOUND')
  await prisma.article.delete({ where: { id } })
}

export async function listCollections(workspaceId: string) {
  return prisma.collection.findMany({
    where: { workspaceId },
    include: { _count: { select: { articles: true } } },
    orderBy: [{ position: 'asc' }, { name: 'asc' }],
  })
}

export async function getCollection(workspaceId: string, id: string) {
  return prisma.collection.findFirst({ where: { id, workspaceId } })
}

export async function createCollection(workspaceId: string, input: CollectionInput) {
  await assertCollection(workspaceId, input.parentId)
  const slug = input.slug
    ? await uniqueCollectionSlug(workspaceId, input.slug)
    : await uniqueCollectionSlug(workspaceId, input.name)
  return prisma.collection.create({
    data: {
      workspaceId,
      name: input.name,
      slug,
      description: input.description ?? null,
      parentId: input.parentId ?? null,
      position: input.position,
    },
  })
}

export async function updateCollection(workspaceId: string, id: string, input: Partial<CollectionInput>) {
  const existing = await prisma.collection.findFirst({ where: { id, workspaceId } })
  if (!existing) throw new HttpError(404, 'Colección no encontrada', 'NOT_FOUND')
  if (input.parentId === id) throw new HttpError(400, 'Una colección no puede ser su propio padre', 'INVALID_PARENT')
  await assertCollection(workspaceId, input.parentId)

  const slug = input.slug
    ? await uniqueCollectionSlug(workspaceId, input.slug, id)
    : existing.slug
  return prisma.collection.update({
    where: { id },
    data: {
      name: input.name ?? existing.name,
      slug,
      description: input.description === undefined ? existing.description : input.description,
      parentId: input.parentId === undefined ? existing.parentId : input.parentId,
      position: input.position ?? existing.position,
    },
  })
}

export async function deleteCollection(workspaceId: string, id: string): Promise<void> {
  const existing = await prisma.collection.findFirst({ where: { id, workspaceId }, select: { id: true } })
  if (!existing) throw new HttpError(404, 'Colección no encontrada', 'NOT_FOUND')
  await prisma.collection.delete({ where: { id } })
}

export interface PublicWorkspace {
  id: string
  name: string
  slug: string
  timezone: string
  locale: string
}

/**
 * El help center es público y no tiene sesión. Resolvemos el workspace por
 * parámetro ?workspace=, variable NEXT_PUBLIC_WORKSPACE_SLUG, sesión (si hay)
 * y, como último recurso, el primer workspace creado (demo local).
 */
export async function getPublicWorkspace(options: { workspaceSlug?: string; sessionWorkspaceId?: string } = {}): Promise<PublicWorkspace> {
  const select = { id: true, name: true, slug: true, timezone: true, locale: true }
  const candidates = [options.workspaceSlug, process.env.NEXT_PUBLIC_WORKSPACE_SLUG, options.sessionWorkspaceId].filter(
    (value): value is string => Boolean(value),
  )
  for (const slugOrId of candidates) {
    const found = await prisma.workspace.findFirst({
      where: { OR: [{ slug: slugOrId }, { id: slugOrId }] },
      select,
    })
    if (found) return found
  }
  if (process.env.NODE_ENV === 'production') {
    throw new HttpError(404, 'Centro de ayuda no configurado: falta ?workspace=', 'NO_WORKSPACE')
  }
  const first = await prisma.workspace.findFirst({ orderBy: { createdAt: 'asc' }, select })
  if (!first) throw new HttpError(404, 'No hay un workspace configurado', 'NO_WORKSPACE')
  return first
}

export async function listPublicCollections(workspaceId: string) {
  const collections = await prisma.collection.findMany({
    where: { workspaceId, articles: { some: { status: 'PUBLISHED' } } },
    include: { articles: { where: { status: 'PUBLISHED' }, select: { id: true } } },
    orderBy: [{ position: 'asc' }, { name: 'asc' }],
  })
  return collections.map(({ articles, ...collection }) => ({ ...collection, articleCount: articles.length }))
}

export async function listPublicArticles(workspaceId: string, collectionId?: string) {
  return prisma.article.findMany({
    where: {
      workspaceId,
      status: 'PUBLISHED',
      ...(collectionId ? { collectionId } : {}),
    },
    select: {
      id: true,
      title: true,
      slug: true,
      excerpt: true,
      publishedAt: true,
      collection: { select: { name: true, slug: true } },
    },
    orderBy: { publishedAt: 'desc' },
  })
}

export async function getPublicArticle(workspaceId: string, slug: string) {
  return prisma.article.findFirst({
    where: { workspaceId, slug, status: 'PUBLISHED' },
    include: { collection: { select: { id: true, name: true, slug: true } } },
  })
}

export async function getPublicCollection(workspaceId: string, slug: string) {
  return prisma.collection.findFirst({
    where: { workspaceId, slug },
    include: {
      articles: {
        where: { status: 'PUBLISHED' },
        orderBy: { publishedAt: 'desc' },
        select: { id: true, title: true, slug: true, excerpt: true, publishedAt: true },
      },
    },
  })
}
