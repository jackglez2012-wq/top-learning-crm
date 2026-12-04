import type {
  ChannelAdapter,
  IntegrationSnapshot,
  NormalizedAttachment,
  NormalizedInbound,
} from '../types'
import {
  asArray,
  asRecord,
  asString,
  buildSetupInfo,
  dateFrom,
  demoHealth,
  demoSendResult,
  parseJsonObject,
  verifyDemoToken,
} from '../shared'
import {
  getHeaderValue,
  isReplay,
  safeEqual,
} from '@/lib/security/webhook'

/** Datos mínimos para registrar el webhook en la Bot API de Telegram. */
export interface TelegramRegistrationInput {
  integration: IntegrationSnapshot
  /** URL pública completa, incluido el token propio de la integración. */
  url: string
  /** secret_token enviado por Telegram en X-Telegram-Bot-Api-Secret-Token. */
  secretToken: string
}

export interface TelegramRegistrationResult {
  ok: boolean
  detail?: string
}

/** Extensión aditiva del adaptador: el registro de webhook no es parte del contrato común. */
export interface TelegramAdapter extends ChannelAdapter {
  registerWebhook(input: TelegramRegistrationInput): Promise<TelegramRegistrationResult>
}

function descriptionOf(record: Record<string, unknown>, fallback: string): string {
  const description = asString(record.description)
  return (description ?? fallback).slice(0, 500)
}

/** Telegram Bot API: secret_token en el header + sendMessage. */
export const telegramAdapter: TelegramAdapter = {
  channel: 'TELEGRAM',

  verifyWebhook(envelope, integration) {
    // Telegram no firma el body: la única prueba es el secret_token de setWebhook.
    const secret =
      integration.credentials.webhookSecret?.trim() ||
      process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ||
      ''
    const received = getHeaderValue(envelope.headers, 'x-telegram-bot-api-secret-token') ?? ''

    if (!secret) {
      // En producción NUNCA basta el token de la URL. El modo DEMO solo se habilita
      // de forma explícita en desarrollo (TELEGRAM_DEMO_MODE=1).
      if (process.env.NODE_ENV !== 'production' && process.env.TELEGRAM_DEMO_MODE === '1') {
        return verifyDemoToken(envelope, integration)
      }
      return {
        ok: false,
        reason: 'Falta el secreto del webhook (webhookSecret o TELEGRAM_WEBHOOK_SECRET)',
      }
    }

    if (!received || !safeEqual(received, secret)) {
      return { ok: false, reason: 'X-Telegram-Bot-Api-Secret-Token inválido' }
    }
    return { ok: true, integrationId: integration.id }
  },

  normalizeInbound(envelope) {
    const payload = parseJsonObject(envelope.rawBody)

    // Dedupe de updates completos: Telegram reintenta el mismo update_id si no
    // recibe 2xx. La idempotencia definitiva sigue siendo externalMessageId.
    const updateId = asString(payload.update_id)
    if (updateId && isReplay(`telegram:${envelope.integrationId}:${updateId}`)) return []

    const out: NormalizedInbound[] = []

    const events: unknown[] = []
    for (const key of ['message', 'edited_message', 'channel_post', 'callback_query']) {
      if (payload[key] !== undefined) events.push(payload[key])
    }

    for (const event of events) {
      const update = asRecord(event)
      const callback = asRecord(update.callback_query)
      const from = asRecord(update.from)
      const chat = asRecord(update.chat)
      const source = callback.message ? asRecord(callback.message) : update
      const fromRecord = Object.keys(from).length ? from : asRecord(callback.from)
      const chatRecord = Object.keys(chat).length ? chat : asRecord(source.chat)
      const messageRecord = callback.message ? asRecord(callback.message) : source

      // Los bots (incluido el nuestro) no generan mensajes entrantes nuevos.
      if (fromRecord.is_bot === true) continue
      const senderId = asString(fromRecord.id)
      const chatId = asString(chatRecord.id)
      if (!senderId || !chatId) continue

      const callbackId = asString(update.id)
      const messageId = asString(messageRecord.message_id)
      // Clave de idempotencia existente: chatId:messageId (callback:… para botones).
      const externalMessageId = callbackId
        ? `callback:${callbackId}`
        : `${chatId}:${messageId ?? 'unknown'}`

      const senderName =
        [asString(fromRecord.first_name), asString(fromRecord.last_name)].filter(Boolean).join(' ') ||
        asString(fromRecord.username)

      const attachments: NormalizedAttachment[] = []
      const photo = asArray(messageRecord.photo)
      const fileId =
        asString(asRecord(photo[photo.length - 1]).file_id) ??
        asString(asRecord(messageRecord.document).file_id) ??
        asString(asRecord(messageRecord.video).file_id) ??
        asString(asRecord(messageRecord.voice).file_id) ??
        asString(asRecord(messageRecord.audio).file_id)
      if (fileId) {
        attachments.push({
          // Telegram requiere getFile para resolver la URL pública.
          url: `telegram-file://${fileId}`,
          mimeType: messageRecord.document
            ? 'application/octet-stream'
            : messageRecord.voice
              ? 'audio/ogg'
              : messageRecord.video
                ? 'video/mp4'
                : messageRecord.audio
                  ? 'audio/mpeg'
                  : 'image/jpeg',
        })
      }

      const text =
        asString(update.callback_query ? asRecord(update.callback_query).data : messageRecord.text) ??
        asString(messageRecord.caption)

      out.push({
        externalMessageId,
        externalConversationId: chatId,
        externalSenderId: chatId, // responder al chat
        senderName,
        direction: 'INBOUND',
        text,
        attachments: attachments.length ? attachments : undefined,
        sentAt: dateFrom(messageRecord.date ?? update.edit_date, 's'),
        raw: {
          updateId,
          messageId,
          chatId,
          username: asString(fromRecord.username),
        },
      })
    }
    return out
  },

  async sendMessage(message, integration) {
    const token = integration.credentials.botToken || process.env.TELEGRAM_BOT_TOKEN || ''
    if (!token) return demoSendResult('telegram')

    const attachments = message.attachments ?? []
    const withMedia = attachments[0]?.url.startsWith('http') === true
    const endpoint = withMedia
      ? attachments[0].mimeType.startsWith('image/')
        ? 'sendPhoto'
        : 'sendDocument'
      : 'sendMessage'
    const payload: Record<string, unknown> = {
      chat_id: message.to,
      ...(withMedia
        ? { photo: attachments[0].url, caption: message.text ?? '' }
        : { text: message.text ?? '' }),
    }
    const response = await fetch(`https://api.telegram.org/bot${token}/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`Telegram Bot API respondió ${response.status}`)
    const data = asRecord(await response.json().catch(() => ({})))
    const result = asRecord(data.result)
    return {
      externalMessageId: asString(result.message_id) ?? `telegram-${Date.now()}`,
      sentAt: new Date(),
      status: 'SENT',
    }
  },

  async registerWebhook({ integration, url, secretToken }) {
    const token = integration.credentials.botToken?.trim() || process.env.TELEGRAM_BOT_TOKEN?.trim() || ''
    if (!token) return { ok: false, detail: 'Falta el bot token de Telegram' }
    if (!secretToken) {
      return { ok: false, detail: 'Falta el secreto del webhook (webhookSecret o TELEGRAM_WEBHOOK_SECRET)' }
    }

    try {
      // getMe verifica que el bot exista antes de sobreescribir su webhook.
      const meResponse = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
        method: 'GET',
        signal: AbortSignal.timeout(8_000),
        cache: 'no-store',
      })
      const me = asRecord(await meResponse.json().catch(() => ({})))
      if (!meResponse.ok || me.ok !== true) {
        return { ok: false, detail: descriptionOf(me, `getMe respondió ${meResponse.status}`) }
      }

      const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url,
          secret_token: secretToken,
          allowed_updates: ['message', 'callback_query'],
        }),
        signal: AbortSignal.timeout(10_000),
      })
      const data = asRecord(await response.json().catch(() => ({})))
      const ok = response.ok && data.ok === true
      return {
        ok,
        detail: ok
          ? `Webhook registrado y verificado para ${asString(asRecord(me.result).username) ?? 'el bot'}`
          : descriptionOf(data, `setWebhook respondió ${response.status}`),
      }
    } catch {
      // No devolver la URL: contiene el token del webhook.
      return { ok: false, detail: 'No se pudo contactar con Telegram Bot API' }
    }
  },

  getSetupInfo(ctx) {
    const info = buildSetupInfo('TELEGRAM', ctx, {
      extraInstructions: [
        'Crea el bot con @BotFather y pega aquí el bot token (nunca se muestra en la UI).',
        'Registra el webhook con setWebhook usando la URL indicada y el mismo valor en secret_token; Telegram lo devuelve como X-Telegram-Bot-Api-Secret-Token.',
        'No configures el mismo bot con el Telegram Trigger de n8n simultáneamente: elige un único destino de updates.',
        'El CRM recibe los updates de Telegram y reenvía los eventos a n8n (WebhookDelivery); n8n responde a POST /api/n8n/respond.',
        'El modo DEMO del webhook solo existe en desarrollo con TELEGRAM_DEMO_MODE=1; en producción el secret_token es obligatorio.',
      ],
    })
    // El texto genérico de constants.ts se alinea con el botón real de la UI.
    return {
      ...info,
      instructions: info.instructions.map((instruction) => ({
        ...instruction,
        detail: instruction.detail.replace('Probar y registrar', 'Registrar webhook'),
      })),
    }
  },

  async healthCheck(integration) {
    const token = integration.credentials.botToken?.trim() || process.env.TELEGRAM_BOT_TOKEN?.trim() || ''
    if (!token) return demoHealth()
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
        method: 'GET',
        signal: AbortSignal.timeout(8_000),
        cache: 'no-store',
      })
      const data = asRecord(await response.json().catch(() => ({})))
      const ok = response.ok && data.ok === true
      const username = asString(asRecord(data.result).username)
      return {
        ok,
        detail: ok
          ? `Bot verificado con getMe${username ? `: @${username}` : ''}`
          : descriptionOf(data, `getMe respondió ${response.status}`),
        checkedAt: new Date(),
      }
    } catch {
      return { ok: false, detail: 'No se pudo contactar con Telegram Bot API', checkedAt: new Date() }
    }
  },
}
