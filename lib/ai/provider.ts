/**
 * Capa IA desacoplada y opcional.
 *
 * La aplicación funciona al 100% sin proveedor externo: cuando la IA está
 * desactivada (o no hay credenciales) se usa KeywordProvider, que es
 * determinista, no hace llamadas de red y busca en el help center local.
 */
import { prisma } from '@/lib/db'
import { OpenAiProvider } from '@/lib/ai/openai'
import { OllamaProvider } from '@/lib/ai/ollama'

export interface AiGenerateOptions {
  system?: string
  maxTokens?: number
  temperature?: number
  /** Necesario para que el proveedor local pueda consultar el help center. */
  workspaceId?: string
  kind?: string
}

export interface AiProvider {
  readonly name: string
  generate(prompt: string, options?: AiGenerateOptions): Promise<string>
  embed?(text: string): Promise<number[]>
}

export interface AiProviderSetting {
  enabled: boolean
  provider: string
  model: string
  features?: unknown
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2)
}

/**
 * Proveedor local de respaldo: sin red, sin aleatoriedad, basado en artículos
 * publicados del workspace. Nunca lanza por falta de configuración.
 */
export class KeywordProvider implements AiProvider {
  readonly name = 'keyword'

  async generate(prompt: string, options?: AiGenerateOptions): Promise<string> {
    const workspaceId = options?.workspaceId
    let best: { title: string; excerpt: string | null; body: string; score: number } | null = null

    if (workspaceId) {
      const terms = tokenize(prompt)
      const articles = await prisma.article.findMany({
        where: { workspaceId, status: 'PUBLISHED' },
        select: { title: true, excerpt: true, body: true },
        take: 50,
      })
      for (const article of articles) {
        const haystack = tokenize(`${article.title} ${article.excerpt ?? ''} ${article.body}`)
        const set = new Set(haystack)
        const score = terms.reduce((total, term) => total + (set.has(term) ? 1 : 0), 0)
        if (score > 0 && (best === null || score > best.score)) {
          best = { ...article, score }
        }
      }
    }

    if (best) {
      const excerpt = (best.excerpt || best.body)
        .replace(/[#*`>-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 280)
      const line = excerpt.length < 280 ? excerpt : `${excerpt}…`
      return `Respuesta sugerida (modo local, basada en «${best.title}»): ${line}`
    }

    return 'Gracias por escribirnos. Hemos recibido tu mensaje y te responderemos a la brevedad con la información de nuestro centro de ayuda.'
  }
}

/** Resuelve el proveedor activo. Nunca lanza: ante cualquier duda usa el local. */
export function getAiProvider(setting?: AiProviderSetting | null): AiProvider {
  const envEnabled = process.env.AI_ENABLED === 'true'
  const enabled = setting?.enabled === true && envEnabled
  if (!enabled) return new KeywordProvider()

  const provider = (setting?.provider ?? process.env.AI_PROVIDER ?? 'openai').toLowerCase()
  const model = setting?.model ?? process.env.AI_MODEL ?? 'gpt-4o-mini'

  try {
    if (provider === 'openai' && process.env.OPENAI_API_KEY) {
      return new OpenAiProvider(model, process.env.OPENAI_API_KEY)
    }
    if (provider === 'ollama' && process.env.OLLAMA_BASE_URL) {
      return new OllamaProvider(model, process.env.OLLAMA_BASE_URL)
    }
  } catch {
    // Configuración incompleta: degradamos al proveedor local sin lanzar.
  }
  return new KeywordProvider()
}
