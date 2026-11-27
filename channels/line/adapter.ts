import { randomUUID } from 'node:crypto'
import type { ChannelAdapter, NormalizedInbound } from '../types'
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
import { verifyLineSignature } from '@/lib/security/webhook'

const LINE_API = 'https://api.line.me/v2/bot'

/** LINE Messaging API: firma base64 HMAC-SHA256 del raw body + Push/Reply API. */
export const lineAdapter: ChannelAdapter = {
  channel: 'LINE',

  verifyWebhook(envelope, integration) {
    const secret = integration.credentials.channelSecret || process.env.LINE_CHANNEL_SECRET || ''
    if (!secret) return verifyDemoToken(envelope, integration)
    const header = envelope.headers['x-line-signature']
    const signature = Array.isArray(header) ? header[0] : header
    if (!verifyLineSignature(envelope.rawBody, signature, secret)) {
      return { ok: false, reason: 'X-Line-Signature inválida' }
    }
    return { ok: true, integrationId: integration.id }
  },

  normalizeInbound(envelope) {
    const payload = parseJsonObject(envelope.rawBody)
    const out: NormalizedInbound[] = []

    // LINE puede enviar `events: []` como prueba de comunicación: no lanzar.
    for (const item of asArray(payload.events)) {
      const event = asRecord(item)
      if (event.type !== 'message') continue // follow/unfollow/postback no son mensajes
      const source = asRecord(event.source)
      const message = asRecord(event.message)
      const userId = asString(source.userId)
      const id = asString(message.id)
      if (!id || !userId) continue

      const conversationId =
        asString(source.groupId) ?? asString(source.roomId) ?? userId
      const type = asString(message.type) ?? 'text'
      const attachments =
        type === 'image' || type === 'video' || type === 'audio' || type === 'file'
          ? [
              {
                // El contenido se descarga con GET /v2/bot/message/{id}/content
                // (requiere el channel access token).
                url: `${LINE_API}/message/${id}/content`,
                mimeType:
                  type === 'image'
                    ? 'image/jpeg'
                    : type === 'video'
                      ? 'video/mp4'
                      : type === 'audio'
                        ? 'audio/mpeg'
                        : 'application/octet-stream',
              },
            ]
          : undefined

      out.push({
        externalMessageId: id,
        externalConversationId: conversationId,
        externalSenderId: conversationId, // responder al chat/group/room
        senderName: asString(source.displayName),
        direction: 'INBOUND',
        text: asString(message.text),
        attachments,
        sentAt: dateFrom(event.timestamp, 'ms'),
        raw: { id, userId, type, destination: asString(payload.destination) },
      })
    }
    return out
  },

  async sendMessage(message, integration) {
    const token = integration.credentials.accessToken || process.env.LINE_CHANNEL_ACCESS_TOKEN || ''
    if (!token) return demoSendResult('line')

    const replyToken = asString(message.metadata?.replyToken)
    const useReply = Boolean(replyToken)
    const url = useReply ? `${LINE_API}/message/reply` : `${LINE_API}/message/push`
    const body = useReply
      ? { replyToken, messages: [{ type: 'text', text: message.text ?? '' }] }
      : { to: message.to, messages: [{ type: 'text', text: message.text ?? '' }] }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        // Idempotencia de LINE (UUID) para evitar duplicados en reintentos.
        'X-Line-Retry-Key': randomUUID(),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`LINE Messaging API respondió ${response.status}`)
    const data = asRecord(await response.json().catch(() => ({})))
    const sent = asArray(data.sentMessages)[0]
    return {
      externalMessageId: asString(asRecord(sent).id) ?? `line-${Date.now()}`,
      sentAt: new Date(),
      status: 'SENT',
    }
  },

  getSetupInfo(ctx) {
    return buildSetupInfo('LINE', ctx, {
      extraInstructions: [
        'Pulsa Verify en LINE Developers Console y activa "Use webhook".',
        'Desactiva "Auto-reply" para no duplicar respuestas.',
      ],
    })
  },

  async healthCheck(integration) {
    if (isDemo(integration, ['accessToken'])) return demoHealth()
    const token = integration.credentials.accessToken
    return probe(`${LINE_API}/info`, { Authorization: `Bearer ${token}` }, 'Canal de LINE accesible')
  },
}
