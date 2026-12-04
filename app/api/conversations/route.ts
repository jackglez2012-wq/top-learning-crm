import { z } from 'zod'
import { withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { CHANNEL_IDS, CONVERSATION_MODES, CONVERSATION_STATUSES } from '@/lib/constants'
import { apiOk } from '@/lib/utils'
import { listConversations } from '@/services/conversations'

const querySchema = z.object({
  channel: z.enum(CHANNEL_IDS).optional(),
  status: z.enum(CONVERSATION_STATUSES).optional(),
  assigneeId: z.string().min(1).optional(),
  mode: z.enum(CONVERSATION_MODES).optional(),
  teamId: z.string().min(1).optional(),
  contactId: z.string().min(1).optional(),
  unread: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((value) => value === 'true' || value === '1'),
  search: z.string().max(200).optional(),
  tagId: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.coerce.number().int().min(0).default(0),
})

export const GET = withErrors(async (req: Request) => {
  const session = await requireUser()

  const raw: Record<string, string> = {}
  for (const [key, value] of new URL(req.url).searchParams) {
    if (value !== '') raw[key] = value
  }
  const query = querySchema.parse(raw)

  const result = await listConversations({
    workspaceId: session.workspaceId,
    ...query,
  })
  return apiOk(result)
})
