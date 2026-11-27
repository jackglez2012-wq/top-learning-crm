/** Proveedor Ollama local/remoto usando fetch nativo. */
import { z } from 'zod'
import type { AiGenerateOptions, AiProvider } from '@/lib/ai/provider'

const chatSchema = z.object({
  message: z.object({ content: z.string() }),
})

const embeddingsSchema = z.object({
  embedding: z.array(z.number()),
})

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/$/, '')}${path}`
}

export class OllamaProvider implements AiProvider {
  readonly name = 'ollama'

  constructor(
    private readonly model: string,
    private readonly baseUrl: string,
  ) {}

  private get embeddingModel() {
    return process.env.OLLAMA_EMBEDDING_MODEL || 'nomic-embed-text'
  }

  async generate(prompt: string, options?: AiGenerateOptions): Promise<string> {
    const response = await fetch(joinUrl(this.baseUrl, '/api/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        stream: false,
        messages: [
          {
            role: 'system',
            content: options?.system ?? 'Eres un asistente de soporte en español. Responde de forma breve y útil.',
          },
          { role: 'user', content: prompt },
        ],
        options: { temperature: options?.temperature ?? 0.2, num_predict: options?.maxTokens ?? 300 },
      }),
    })
    if (!response.ok) throw new Error(`Ollama devolvió ${response.status}`)
    const parsed = chatSchema.safeParse(await response.json() as unknown)
    if (!parsed.success) throw new Error('Respuesta de Ollama no válida')
    return parsed.data.message.content
  }

  async embed(text: string): Promise<number[]> {
    const response = await fetch(joinUrl(this.baseUrl, '/api/embeddings'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.embeddingModel, prompt: text }),
    })
    if (!response.ok) throw new Error(`Ollama embeddings devolvió ${response.status}`)
    const parsed = embeddingsSchema.safeParse(await response.json() as unknown)
    if (!parsed.success) throw new Error('Respuesta de embeddings de Ollama no válida')
    return parsed.data.embedding
  }
}
