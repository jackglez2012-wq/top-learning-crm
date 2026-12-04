/**
 * Automatizaciones disparadas por mensajes entrantes.
 * Reglas activas: condiciones { channels, keywords, mode } y acciones
 * NOTIFY_WEBHOOK | FIXED_REPLY | TAG_CONVERSATION.
 */
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { HttpError } from '@/lib/api'
import { AUTOMATION_ACTIONS } from '@/lib/constants'
import { prisma } from '@/lib/db'
import { enqueueJob } from '@/lib/jobs/enqueue'
import { publishEvent } from '@/lib/realtime/publish'
import { safeJson } from '@/lib/utils'
import { dispatchWebhook } from '@/services/webhooks'

export const automationConditionsSchema = z.object({
  channels: z.array(z.string().trim().min(1)).optional(),
  keywords: z.array(z.string().trim().min(1)).optional(),
  mode: z.string().trim().optional(),
})

export const automationConfigSchema = z.object({
  /** FIXED_REPLY */
  text: z.string().optional(),
  /** TAG_CONVERSATION */
  tagId: z.string().optional(),
  /** NOTIFY_WEBHOOK (por defecto message.created) */
  eventType: z.string().optional(),
})

export const automationCreateSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
  enabled: z.boolean().default(true),
  trigger: z.string().trim().min(1).default('MESSAGE_CREATED'),
  conditions: automationConditionsSchema.default({}),
  action: z.enum(AUTOMATION_ACTIONS),
  config: automationConfigSchema.default({}),
})

export const automationUpdateSchema = automationCreateSchema.partial()

export type AutomationConditions = z.infer<typeof automationConditionsSchema>
export type AutomationConfig = z.infer<typeof automationConfigSchema>
export type AutomationCreateInput = z.infer<typeof automationCreateSchema>
export type AutomationUpdateInput = z.infer<typeof automationUpdateSchema>

export interface RunAutomationsInput {
  workspaceId: string
  conversationId: string
  messageId: string
  channel: string
  content: string
}

export async function listAutomations(workspaceId: string) {
  return prisma.automationRule.findMany({
    where: { workspaceId },
    orderBy: { createdAt: 'desc' },
  })
}

export async function getAutomation(workspaceId: string, id: string) {
  return prisma.automationRule.findFirst({ where: { id, workspaceId } })
}

export async function createAutomation(workspaceId: string, input: AutomationCreateInput) {
  const existing = await prisma.automationRule.findFirst({
    where: { workspaceId, name: input.name },
    select: { id: true },
  })
  if (existing) throw new HttpError(409, 'Ya existe una regla con ese nombre', 'CONFLICT')
  return prisma.automationRule.create({
    data: {
      workspaceId,
      name: input.name,
      enabled: input.enabled,
      trigger: input.trigger,
      conditions: input.conditions as Prisma.InputJsonValue,
      action: input.action,
      config: input.config as Prisma.InputJsonValue,
    },
  })
}

export async function updateAutomation(
  workspaceId: string,
  id: string,
  input: AutomationUpdateInput,
) {
  const existing = await prisma.automationRule.findFirst({
    where: { id, workspaceId },
    select: { id: true },
  })
  if (!existing) throw new HttpError(404, 'Regla no encontrada', 'NOT_FOUND')

  if (input.name) {
    const duplicate = await prisma.automationRule.findFirst({
      where: { workspaceId, name: input.name, id: { not: id } },
      select: { id: true },
    })
    if (duplicate) throw new HttpError(409, 'Ya existe una regla con ese nombre', 'CONFLICT')
  }

  return prisma.automationRule.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      ...(input.trigger !== undefined ? { trigger: input.trigger } : {}),
      ...(input.conditions !== undefined ? { conditions: input.conditions as Prisma.InputJsonValue } : {}),
      ...(input.action !== undefined ? { action: input.action } : {}),
      ...(input.config !== undefined ? { config: input.config as Prisma.InputJsonValue } : {}),
    },
  })
}

export async function deleteAutomation(workspaceId: string, id: string): Promise<void> {
  const result = await prisma.automationRule.deleteMany({ where: { id, workspaceId } })
  if (result.count === 0) throw new HttpError(404, 'Regla no encontrada', 'NOT_FOUND')
}

/**
 * Crea una respuesta saliente de automatización. Comprueba el modo justo antes
 * de persistir: en modo HUMAN no se genera nada (423).
 */
export async function createFixedReply(input: {
  workspaceId: string
  conversationId: string
  text: string
}): Promise<string> {
  const conversation = await prisma.conversation.findFirst({
    where: { id: input.conversationId, workspaceId: input.workspaceId },
    select: { id: true, integrationId: true, mode: true, firstReplyAt: true },
  })
  if (!conversation) throw new HttpError(404, 'Conversación no encontrada', 'NOT_FOUND')
  if (conversation.mode !== 'AUTOMATIC') {
    throw new HttpError(423, 'La conversación está en modo humano', 'MODE_HUMAN')
  }

  const now = new Date()
  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: {
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        integrationId: conversation.integrationId,
        direction: 'OUTBOUND',
        senderType: 'BOT',
        body: input.text,
        status: 'QUEUED',
        origin: 'AUTOMATION',
        isInternal: false,
      },
      select: { id: true },
    })
    await tx.conversation.update({
      where: { id: conversation.id },
      data: {
        lastMessageAt: now,
        ...(!conversation.firstReplyAt ? { firstReplyAt: now } : {}),
      },
    })
    return created
  })

  await enqueueJob({
    workspaceId: input.workspaceId,
    kind: 'SEND_MESSAGE',
    payload: { messageId: message.id },
    idempotencyKey: `send:${message.id}`,
  })
  await publishEvent(input.workspaceId, 'message.created', {
    conversationId: conversation.id,
    messageId: message.id,
    isInternal: false,
    origin: 'AUTOMATION',
  })
  return message.id
}

function matchesConditions(
  conditions: AutomationConditions,
  input: RunAutomationsInput,
  mode: string,
): boolean {
  if (conditions.channels && conditions.channels.length > 0) {
    if (!conditions.channels.includes(input.channel)) return false
  }
  if (conditions.mode && conditions.mode !== mode) return false
  if (conditions.keywords && conditions.keywords.length > 0) {
    const content = input.content.toLowerCase()
    if (!conditions.keywords.some((keyword) => content.includes(keyword.toLowerCase()))) return false
  }
  return true
}

/** Evalúa las reglas activas del workspace para un mensaje entrante. */
export async function runAutomations(input: RunAutomationsInput): Promise<void> {
  const [rules, conversation] = await Promise.all([
    prisma.automationRule.findMany({
      where: { workspaceId: input.workspaceId, enabled: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.conversation.findFirst({
      where: { id: input.conversationId, workspaceId: input.workspaceId },
      select: {
        id: true,
        mode: true,
        contactId: true,
        integration: { select: { channel: true } },
      },
    }),
  ])
  if (!conversation) return

  const channel = input.channel || conversation.integration.channel
  for (const rule of rules) {
    if (rule.trigger !== 'MESSAGE_CREATED') continue
    const conditions = safeJson<AutomationConditions>(rule.conditions, {})
    if (!matchesConditions(conditions, { ...input, channel }, conversation.mode)) continue

    const config = safeJson<AutomationConfig>(rule.config, {})
    try {
      switch (rule.action) {
        case 'NOTIFY_WEBHOOK':
          await dispatchWebhook({
            workspaceId: input.workspaceId,
            eventType: config.eventType ?? 'message.created',
            contactId: conversation.contactId,
            conversationId: input.conversationId,
            messageId: input.messageId,
            channel,
            direction: 'INBOUND',
            content: input.content,
            mode: conversation.mode,
          })
          break
        case 'FIXED_REPLY':
          // Doble comprobación de modo: createFixedReply lo vuelve a verificar.
          if (conversation.mode === 'AUTOMATIC' && config.text?.trim()) {
            await createFixedReply({
              workspaceId: input.workspaceId,
              conversationId: input.conversationId,
              text: config.text,
            })
          }
          break
        case 'TAG_CONVERSATION': {
          const tagId = config.tagId?.trim()
          if (!tagId) break
          const tag = await prisma.tag.findFirst({
            where: { id: tagId, workspaceId: input.workspaceId },
            select: { id: true },
          })
          if (!tag) break
          await prisma.conversationTag.upsert({
            where: { conversationId_tagId: { conversationId: input.conversationId, tagId: tag.id } },
            create: { conversationId: input.conversationId, tagId: tag.id },
            update: {},
          })
          break
        }
        default:
          break
      }
    } catch (error) {
      // Una regla fallida no debe detener las demás ni al webhook entrante.
      console.error('[automations]', rule.id, error instanceof Error ? error.message : 'Error inesperado')
    }
  }
}
