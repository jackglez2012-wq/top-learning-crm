import { z } from 'zod'
import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { TASK_STATUSES } from '@/lib/constants'
import { apiOk } from '@/lib/utils'
import { createTask, listTasks, taskCreateSchema } from '@/services/crm'

export const GET = withErrors(async (req: Request) => {
  const session = await requireUser()
  const url = new URL(req.url)
  const status = z.enum(TASK_STATUSES).optional().parse(url.searchParams.get('status') || undefined)
  const assigneeId = url.searchParams.get('assigneeId') || undefined
  const overdue =
    z.enum(['true', 'false']).optional().parse(url.searchParams.get('overdue') || undefined) === 'true'
  const tasks = await listTasks(session.workspaceId, { status, assigneeId, overdue })
  return apiOk(tasks)
})

export const POST = withErrors(async (req: Request) => {
  const session = await requireUser()
  const input = await readJson(req, taskCreateSchema)
  return apiOk(
    await createTask(session.workspaceId, { ...input, status: input.status ?? 'TODO', priority: input.priority ?? 'NORMAL' }),
    { status: 201 },
  )
})
