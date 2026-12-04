import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { getAdapter } from '@/channels/registry'
import type { TelegramAdapter } from '@/channels/telegram/adapter'
import { readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { apiError, apiOk } from '@/lib/utils'
import { getAppUrl, toSnapshot } from '@/services/integrations'

interface RouteContext {
  params: Promise<{ id: string }>
}

const bodySchema = z.object({ confirm: z.boolean().optional() })

/**
 * Registra el webhook de Telegram en la Bot API. Sobrescribe el webhook actual
 * del bot, por eso exige confirmación explícita y permisos de administrador.
 */
export const POST = withErrors(async (request: Request, { params }: RouteContext) => {
  const session = await requireAdmin()
  const { id } = await params

  const input = await readJson(request, bodySchema)
  if (input.confirm !== true) {
    return apiError(
      'CONFIRMATION_REQUIRED',
      'Esta acción sobrescribe el webhook del bot en Telegram. Envía { "confirm": true } para continuar.',
      428,
    )
  }

  const integration = await prisma.channelIntegration.findFirst({
    where: { id, workspaceId: session.workspaceId },
  })
  if (!integration) return apiError('NOT_FOUND', 'Integración no encontrada', 404)
  if (integration.channel !== 'TELEGRAM') {
    return apiError('UNSUPPORTED_CHANNEL', 'El registro de webhook solo está disponible para Telegram', 400)
  }

  const adapter = getAdapter(integration.channel) as TelegramAdapter | undefined
  if (!adapter || adapter.channel !== 'TELEGRAM') {
    return apiError('UNSUPPORTED_CHANNEL', 'Canal no soportado', 400)
  }

  const snapshot = await toSnapshot(integration)
  const botToken = snapshot.credentials.botToken?.trim() || process.env.TELEGRAM_BOT_TOKEN?.trim() || ''
  const secret =
    snapshot.credentials.webhookSecret?.trim() || process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || ''

  if (!botToken || !secret) {
    const detail = !botToken
      ? 'Falta el bot token de Telegram (credencial botToken o TELEGRAM_BOT_TOKEN)'
      : 'Falta el secreto del webhook (credencial webhookSecret o TELEGRAM_WEBHOOK_SECRET)'
    await prisma.channelIntegration.update({
      where: { id },
      data: { status: 'CONFIG_PENDING', lastError: detail },
    })
    return apiError('CONFIG_PENDING', detail, 428)
  }

  const webhookUrl = `${getAppUrl()}/api/webhooks/telegram?token=${snapshot.webhookToken ?? ''}`
  const result = await adapter.registerWebhook({
    integration: snapshot,
    url: webhookUrl,
    secretToken: secret,
  })
  const status = result.ok ? 'CONNECTED' : 'ERROR'

  await prisma.channelIntegration.update({
    where: { id },
    data: {
      status,
      lastError: result.ok ? null : (result.detail ?? 'No se pudo registrar el webhook').slice(0, 500),
      healthCheckedAt: new Date(),
      lastSyncedAt: new Date(),
    },
  })
  await prisma.auditLog.create({
    data: {
      workspaceId: session.workspaceId,
      action: 'integration.webhook.registered',
      targetType: 'ChannelIntegration',
      targetId: id,
      metadata: { channel: 'TELEGRAM', ok: result.ok } as Prisma.InputJsonValue,
    },
  })

  return apiOk(
    {
      ok: result.ok,
      status,
      detail: result.detail,
      webhookUrl,
    },
    { status: result.ok ? 200 : 502 },
  )
})
