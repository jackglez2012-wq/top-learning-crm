/** Proveedor OpenAI-compatible usando fetch nativo (sin SDKs ni dependencias nuevas).
 * Sirve para OpenAI y para OpenRouter (baseUrl https://openrouter.ai/api/v1). */
import { z } from 'zod'
import type { AiGenerateOptions, AiProvider } from '@/lib/ai/provider'

const chatSchema = z.object({
  choices: z.array(
    z.object({
      message: z.object({ content: z.string().nullable().optional() }),
    }),
  ),
})

const embeddingsSchema = z.object({
  data: z.array(z.object({ embedding: z.array(z.number()) })),
})

export interface OpenAiCompatibleOptions {
  baseUrl?: string
  name?: string
}

/** Solo modelos gratuitos de OpenRouter (terminan en :free). */
export const OPENROUTER_FREE_MODELS = [
  'meta/muse-ember-1.1:free',
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
] as const

export class OpenAiProvider implements AiProvider {
  readonly name: string
  private readonly baseUrl: string
  /** Modelo efectivo. En OpenRouter se fuerza un modelo :free. */
  readonly model: string

  constructor(
    model: string,
    private readonly apiKey: string,
    options: OpenAiCompatibleOptions = {},
  ) {
    this.baseUrl = (options.baseUrl ?? 'https://api.openai.com/v1').replace(/\/$/, '')
    this.name = options.name ?? 'openai'
    this.model =
      this.name === 'openrouter' && !model.endsWith(':free') ? OPENROUTER_FREE_MODELS[0] : model
  }

  private get embeddingModel() {
    return process.env.AI_EMBEDDING_MODEL || 'text-embedding-3-small'
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.apiKey}`,
    }
    // OpenRouter recomienda identificar la app; es inocuo en otros proveedores.
    headers['HTTP-Referer'] = process.env.NEXT_PUBLIC_APP_URL || 'https://top-learning-crm.vercel.app'
    headers['X-Title'] = 'Top Learning CRM'
    return headers
  }

  async generate(prompt: string, options?: AiGenerateOptions): Promise<string> {
    if (!this.apiKey) throw new Error(`${this.name}: API key no configurada`)
    // Algunos modelos gratuitos de OpenRouter razonan antes de responder:
    // con un presupuesto muy bajo devuelven content vacío. Se garantiza un mínimo.
    const maxTokens = Math.min(Math.max(options?.maxTokens ?? 600, 700), 1600)
    const messages = [
      {
        role: 'system',
        content: options?.system ?? 'Eres un asistente de soporte en español. Responde de forma breve y útil.',
      },
      { role: 'user', content: prompt },
    ]

    // En OpenRouter solo se usan modelos :free, con respaldo entre gratuitos ante 429/5xx.
    const modelsToTry: string[] =
      this.name === 'openrouter'
        ? [this.model, ...OPENROUTER_FREE_MODELS.filter((item) => item !== this.model)]
        : [this.model]

    let lastError: Error | null = null
    for (const model of modelsToTry) {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature: options?.temperature ?? 0.3,
        }),
      })
      if (!response.ok) {
        lastError = new Error(`${this.name} devolvió ${response.status} (${model})`)
        // Solo tiene sentido probar el siguiente modelo gratuito ante límites/errores temporales.
        if (this.name === 'openrouter' && (response.status === 429 || response.status === 502 || response.status === 503 || response.status === 404)) {
          continue
        }
        throw lastError
      }
      const parsed = chatSchema.safeParse(await response.json() as unknown)
      if (!parsed.success) throw new Error(`Respuesta de ${this.name} no válida`)
      const content = (parsed.data.choices[0]?.message?.content ?? '').trim()
      if (content) return content
      lastError = new Error(`Respuesta vacía de ${this.name} (${model})`)
    }
    throw lastError ?? new Error(`Sin respuesta de ${this.name}`)
  }

  async embed(text: string): Promise<number[]> {
    if (!this.apiKey) throw new Error(`${this.name}: API key no configurada`)
    // Todo gratis: los embeddings no se usan en OpenRouter; la búsqueda RAG
    // sigue funcionando por coincidencia de palabras (sin costo).
    if (this.name === 'openrouter') throw new Error('Embeddings desactivados en OpenRouter (solo modelos free de chat)')
    const response = await fetch(`${this.baseUrl}/embeddings`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ model: this.embeddingModel, input: text }),
    })
    if (!response.ok) throw new Error(`${this.name} embeddings devolvió ${response.status}`)
    const parsed = embeddingsSchema.safeParse(await response.json() as unknown)
    if (!parsed.success) throw new Error('Respuesta de embeddings no válida')
    return parsed.data.data[0]?.embedding ?? []
  }
}
