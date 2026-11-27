import type { ChannelAdapter, NormalizedInbound, NormalizedAttachment } from '../types'
import {
  asArray,
  asRecord,
  asString,
  buildSetupInfo,
  dateFrom,
  demoHealth,
  demoSendResult,
  isDemo,
  parseJsonObject,
  probe,
  verifyDemoToken,
} from '../shared'
import { verifyTelegramSecret } from '@/lib/security/webhook'

/** Telegram Bot API: secret_token en el header + sendMessage. */
export const telegramAdapter: ChannelAdapter = {
  channel: 'TELEGRAM',

  verifyWebhook(envelope, integration) {
    const secret = integration.credentials.webhookSecret || process.env.TELEGRAM_WEBHOOK_SECRET || ''
    // Telegram no usa HMAC; compara el secret_token configurado en setWebhook.
    if (!secret) return verifyDemoToken(envelope, integration)
    const header = envelope.headers['x-telegram-bot-api-secret-token']
    const received = Array.isArray(header) ? header[0] : header
    if (!verifyTelegramSecret(received, secret)) {
      return { ok: false, reason: 'X-Telegram-Bot-Api-Secret-Token inválido' }
    }
    return { ok: true, integrationId: integration.id }
  },

  normalizeInbound(envelope) {
    const payload = parseJsonObject(envelope.rawBody)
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
          // Telegram requiere getFile para resolver la URL pública; se guarda la
          // referencia y el job FETCH_ATTACHMENT se encarga de descargarla.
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
          updateId: asString(payload.update_id),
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

  getSetupInfo(ctx) {
    return buildSetupInfo('TELEGRAM', ctx, {
      extraInstructions: [
        'Registra el webhook con setWebhook usando esta URL y el mismo secret_token.',
        'El bot debe tener el comando /start activo para que el usuario escriba primero.',
      ],
    })
  },

  async healthCheck(integration) {
    if (isDemo(integration, ['botToken'])) return demoHealth()
    const token = integration.credentials.botToken
    return probe(`https://api.telegram.org/bot${token}/getMe`, {}, 'Bot de Telegram accesible')
  },
}
