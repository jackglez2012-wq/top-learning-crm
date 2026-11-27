import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'

export interface EnqueueInput {
  workspaceId?: string | null
  kind: string
  payload: Record<string, unknown>
  idempotencyKey?: string
  runAt?: Date
  maxAttempts?: number
}

/** Encola un trabajo durable. Con idempotencyKey, reenviar el mismo trabajo no crea duplicados. */
export async function enqueueJob(input: EnqueueInput): Promise<string> {
  if (input.workspaceId && input.idempotencyKey) {
    const existing = await prisma.job.findFirst({
      where: { workspaceId: input.workspaceId, idempotencyKey: input.idempotencyKey },
      select: { id: true },
    })
    if (existing) return existing.id
  }

  const job = await prisma.job.create({
    data: {
      workspaceId: input.workspaceId ?? null,
      kind: input.kind,
      payload: input.payload as Prisma.InputJsonValue,
      idempotencyKey: input.idempotencyKey,
      runAt: input.runAt ?? new Date(),
      maxAttempts: input.maxAttempts ?? 5,
    },
  })
  return job.id
}
