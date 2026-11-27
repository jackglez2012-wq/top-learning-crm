import { z } from 'zod'
import { withErrors, readJson } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { apiOk } from '@/lib/utils'
import { getAiProvider } from '@/lib/ai/provider'
import { buildAnswerPrompt } from '@/lib/ai/prompts'
import { searchKnowledge } from '@/lib/ai/rag'

const searchSchema = z.object({
  query: z.string().trim().min(1, 'Escribe una pregunta').max(500),
})

export const POST = withErrors(async (request: Request) => {
  const session = await requireUser()
  const input = await readJson(request, searchSchema)

  const chunks = await searchKnowledge(session.workspaceId, input.query)
  const setting = await prisma.aiSetting.findUnique({ where: { workspaceId: session.workspaceId } })
  const provider = getAiProvider(setting)
  const enabled = setting?.enabled === true && process.env.AI_ENABLED === 'true'

  let answer = ''
  if (chunks.length > 0) {
    const { system, prompt } = buildAnswerPrompt(input.query, chunks)
    try {
      answer = await provider.generate(prompt, {
        system,
        workspaceId: session.workspaceId,
        maxTokens: 220,
      })
    } catch {
      answer = ''
    }
  }

  if (!answer.trim()) {
    answer =
      chunks.length > 0
        ? `Encontré ${chunks.length} fragmento(s) en el centro de ayuda: ${chunks
            .slice(0, 3)
            .map((chunk) => chunk.content.replace(/\s+/g, ' ').slice(0, 160))
            .join(' | ')}`
        : 'No encontré información en el centro de ayuda con esos términos.'
  }

  return apiOk({ chunks, answer, provider: provider.name, enabled })
})
