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

export interface ResolvedAiConfig {
  enabled: boolean
  /** Nombre del proveedor que realmente se usaría (openrouter | openai | ollama | keyword). */
  provider: string
  model: string
}

export const OPENROUTER_DEFAULT_MODEL = 'meta/muse-ember-1.1:free'

/**
 * Resuelve la configuración efectiva de IA.
 * - `AI_ENABLED=true` en el entorno es el interruptor maestro.
 * - Si el workspace tiene una fila AiSetting con enabled=false, manda el workspace.
 * - Si no hay fila, manda el entorno (útil en despliegues solo por variables).
 * - El proveedor/modelo del entorno mandan sobre los guardados, salvo que el
 *   workspace tenga uno propio distinto y no haya variables de proveedor.
 */
export function resolveAiConfig(setting?: AiProviderSetting | null): ResolvedAiConfig {
  const envEnabled = process.env.AI_ENABLED === 'true'
  const enabled = envEnabled && setting?.enabled !== false

  const settingProvider = setting?.provider?.toLowerCase()
  const envProvider = process.env.AI_PROVIDER?.toLowerCase()
  const provider = envProvider || settingProvider || 'openai'

  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim() || ''
  const openAiKey = process.env.OPENAI_API_KEY?.trim() || ''
  const hasOpenAiKey = Boolean(openAiKey && !openAiKey.startsWith('sk-or-'))

  let resolvedProvider = provider
  if (provider === 'openrouter') {
    if (!openRouterKey && !openAiKey.startsWith('sk-or-')) resolvedProvider = 'keyword'
    else resolvedProvider = 'openrouter'
  } else if (provider === 'openai') {
    if (hasOpenAiKey) resolvedProvider = 'openai'
    else if (openRouterKey || openAiKey.startsWith('sk-or-')) resolvedProvider = 'openrouter'
    else resolvedProvider = 'keyword'
  } else if (provider === 'ollama') {
    resolvedProvider = process.env.OLLAMA_BASE_URL ? 'ollama' : 'keyword'
  } else {
    resolvedProvider = 'keyword'
  }

  let model = 'local'
  if (resolvedProvider === 'openrouter') {
    // Todo con modelos Free: se ignora cualquier modelo de pago configurado por error.
    const candidates = [
      process.env.OPENROUTER_MODEL,
      process.env.AI_MODEL,
      settingProvider === 'openrouter' ? setting?.model : undefined,
      OPENROUTER_DEFAULT_MODEL,
    ]
    model = candidates.find((candidate) => candidate?.endsWith(':free')) || OPENROUTER_DEFAULT_MODEL
  } else if (resolvedProvider === 'openai') {
    model = setting?.model && setting.model !== 'gpt-4o-mini' ? setting.model : process.env.AI_MODEL || setting?.model || 'gpt-4o-mini'
  } else if (resolvedProvider === 'ollama') {
    model = setting?.model || process.env.AI_MODEL || 'llama3.1'
  }

  return { enabled: enabled && resolvedProvider !== 'keyword', provider: resolvedProvider, model }
}

/** Resuelve el proveedor activo. Nunca lanza: ante cualquier duda usa el local. */
export function getAiProvider(setting?: AiProviderSetting | null): AiProvider {
  const config = resolveAiConfig(setting)
  if (!config.enabled) return new KeywordProvider()

  try {
    if (config.provider === 'openrouter') {
      const key = process.env.OPENROUTER_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim() || ''
      return new OpenAiProvider(config.model, key, {
        baseUrl: 'https://openrouter.ai/api/v1',
        name: 'openrouter',
      })
    }
    if (config.provider === 'openai') {
      return new OpenAiProvider(config.model, process.env.OPENAI_API_KEY?.trim() || '')
    }
    if (config.provider === 'ollama') {
      return new OllamaProvider(config.model, process.env.OLLAMA_BASE_URL as string)
    }
  } catch {
    // Configuración incompleta: degradamos al proveedor local sin lanzar.
  }
  return new KeywordProvider()
}
