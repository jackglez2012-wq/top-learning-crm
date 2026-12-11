/** Prompts centralizados y versionados para las sugerencias y el RAG. */

export type SuggestionKind = 'REPLY' | 'SUMMARY' | 'CLASSIFICATION' | 'TAGS' | 'SENTIMENT' | 'IMPROVE'

export const PROMPT_VERSION = 'v1'

export interface PromptContext {
  kind: SuggestionKind
  conversation?: { subject?: string | null; status?: string; channel?: string }
  messages?: Array<{ direction: string; body?: string | null }>
  knowledge?: Array<{ title?: string; content: string }>
}

const INSTRUCTIONS: Record<SuggestionKind, string> = {
  REPLY: 'Redacta una respuesta breve, cordial y en español para el agente. Máximo 120 palabras.',
  SUMMARY: 'Resume la conversación en 3 viñetas cortas en español.',
  CLASSIFICATION: 'Clasifica la conversación. Devuelve: intención, idioma y sentimiento, separados por comas.',
  TAGS: 'Sugiere hasta 4 etiquetas cortas en español separadas por comas.',
  SENTIMENT: 'Indica el sentimiento del cliente (positivo, neutro o negativo) y una raz breve.',
  IMPROVE: 'Mejora el texto del agente: corrige ortografía, hazlo cordial, claro y breve, en español. Devuelve solo el texto mejorado, sin explicaciones.',
}

export function buildSuggestionPrompt(context: PromptContext): { system: string; prompt: string } {
  const system = `Eres un asistente interno de Conversa CRM. ${INSTRUCTIONS[context.kind]} Nunca inventes datos del cliente.`
  const transcript = (context.messages ?? [])
    .map((message) => `${message.direction}: ${(message.body ?? '').slice(0, 600)}`)
    .join('\n')
  const knowledge = (context.knowledge ?? [])
    .map((chunk, index) => `[${index + 1}] ${chunk.title ?? 'Artículo'}: ${chunk.content.slice(0, 400)}`)
    .join('\n')
  const header = [
    `Conversación: ${context.conversation?.subject ?? '(sin asunto)'}`,
    `Estado: ${context.conversation?.status ?? 'OPEN'}`,
    `Canal: ${context.conversation?.channel ?? 'desconocido'}`,
  ].join('\n')

  return {
    system,
    prompt: [header, '', 'Historial:', transcript || '(sin mensajes)', '', 'Base de conocimiento:', knowledge || '(sin resultados)', '', 'Tarea:', INSTRUCTIONS[context.kind]].join('\n'),
  }
}

export function buildAnswerPrompt(query: string, chunks: Array<{ content: string; title?: string }>): { system: string; prompt: string } {
  const system = 'Eres el asistente del centro de ayuda de Conversa CRM. Responde solo con la información de los fragmentos proporcionados, en español y con menos de 150 palabras. Si no hay información suficiente, dilo claramente.'
  const context = chunks
    .map((chunk, index) => `[${index + 1}] ${chunk.title ?? 'Artículo'}: ${chunk.content.slice(0, 500)}`)
    .join('\n')
  return {
    system,
    prompt: `Pregunta del usuario: ${query}\n\nFragmentos relevantes:\n${context || '(ninguno)'}\n\nRespuesta:`,
  }
}
