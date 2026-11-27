/** Proveedor OpenAI-compatible usando fetch nativo (sin SDKs ni dependencias nuevas). */
import { z } from 'zod'
import type { AiGenerateOptions, AiProvider } from '@/lib/ai/provider'

const chatSchema = z.object({
  choices: z.array(
    z.object({
      message: z.object({ content: z.string().nullable() }),
    }),
  ),
})

const embeddingsSchema = z.object({
  data: z.array(z.object({ embedding: z.array(z.number()) })),
})

export class OpenAiProvider implements AiProvider {
  readonly name = 'openai'

  constructor(
    private readonly model: string,
    private readonly apiKey: string,
  ) {}

  private get embeddingModel() {
    return process.env.AI_EMBEDDING_MODEL || 'text-embedding-3-small'
  }

  async generate(prompt: string, options?: AiGenerateOptions): Promise<string> {
    if (!this.apiKey) throw new Error('OPENAI_API_KEY no configurada')
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: options?.system ?? 'Eres un asistente de soporte en español. Responde de forma breve y útil.',
          },
          { role: 'user', content: prompt },
        ],
        max_tokens: options?.maxTokens ?? 300,
        temperature: options?.temperature ?? 0.2,
      }),
    })
    if (!response.ok) throw new Error(`OpenAI devolvió ${response.status}`)
    const parsed = chatSchema.safeParse(await response.json() as unknown)
    if (!parsed.success) throw new Error('Respuesta de OpenAI no válida')
    return parsed.data.choices[0]?.message?.content ?? ''
  }

  async embed(text: string): Promise<number[]> {
    if (!this.apiKey) throw new Error('OPENAI_API_KEY no configurada')
    const response = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({ model: this.embeddingModel, input: text }),
    })
    if (!response.ok) throw new Error(`OpenAI embeddings devolvió ${response.status}`)
    const parsed = embeddingsSchema.safeParse(await response.json() as unknown)
    if (!parsed.success) throw new Error('Respuesta de embeddings no válida')
    return parsed.data.data[0]?.embedding ?? []
  }
}
