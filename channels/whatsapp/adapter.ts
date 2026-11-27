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
import { verifyMetaSignature } from '@/lib/security/webhook'

const GRAPH = 'https://graph.facebook.com/v27.0'

/** WhatsApp Cloud API: Graph API + firma X-Hub-Signature-256 + challenge GET. */
export const whatsappAdapter: ChannelAdapter = {
  channel: 'WHATSAPP',

  verifyWebhook(envelope, integration) {
    const secret = integration.credentials.appSecret || process.env.META_APP_SECRET || ''
    // Sin App Secret entramos en modo DEMO: basta el token propio de la URL.
    if (!secret) return verifyDemoToken(envelope, integration)
    const signature = envelope.headers['x-hub-signature-256']
    const value = Array.isArray(signature) ? signature[0] : signature
    if (!verifyMetaSignature(envelope.rawBody, value, secret)) {
      return { ok: false, reason: 'Firma X-Hub-Signature-256 inválida' }
    }
    return { ok: true, integrationId: integration.id }
  },

  normalizeInbound(envelope) {
    const payload = parseJsonObject(envelope.rawBody)
    const out: NormalizedInbound[] = []

    for (const entry of asArray(payload.entry)) {
      const changes = asArray(asRecord(entry).changes)
      for (const change of changes) {
        const value = asRecord(asRecord(change).value)
        // Los `statuses` (sent/delivered/read) son callbacks de mensajes salientes:
        // se ignoran deliberadamente; la actualización de status se maneja fuera
        // del flujo de mensajes entrantes (no debemos crear conversaciones por ello).
        const contacts = asArray(value.contacts)
        const messages = asArray(value.messages)

        for (const item of messages) {
          const message = asRecord(item)
          const id = asString(message.id)
          if (!id || message.is_echo === true) continue

          // Con username de WhatsApp, `from`/`wa_id` pueden faltar: usar BSUID.
          const senderId =
            asString(message.from_user_id) ??
            asString(message.from) ??
            asString(message.user_id)
          if (!senderId) continue

          const contact = contacts.find((candidate) => {
            const c = asRecord(candidate)
            return asString(c.wa_id) === senderId || asString(c.user_id) === senderId
          })
          const contactRecord = asRecord(contact)
          const senderName = asString(contactRecord.name) ?? asString(message.username)

          const media =
            asRecord(message.image) ??
            asRecord(message.document) ??
            asRecord(message.audio) ??
            asRecord(message.video)
          const mediaId = asString(media.id)
          const attachments = mediaId
            ? [
                {
                  // Los media de Graph requieren el token para descargarse; se guarda
                  // la referencia, no el binario (ver FETCH_ATTACHMENT job).
                  url: `${GRAPH}/${mediaId}`,
                  mimeType: asString(message.type) ?? 'application/octet-stream',
                  name: asString(media.filename),
                },
              ]
            : undefined

          const text = asString(asRecord(message.text).body) ?? asString(message.caption)

          out.push({
            externalMessageId: id,
            externalConversationId: senderId,
            externalSenderId: senderId,
            senderName,
            direction: 'INBOUND',
            text,
            attachments,
            sentAt: dateFrom(message.timestamp, 's'),
            raw: {
              id,
              type: asString(message.type),
              from: senderId,
              timestamp: asString(message.timestamp),
            },
          })
        }
      }
    }
    return out
  },

  async sendMessage(message, integration) {
    const token = integration.credentials.accessToken || process.env.WHATSAPP_ACCESS_TOKEN || ''
    const phoneId = integration.credentials.phoneNumberId || integration.identifier || process.env.WHATSAPP_PHONE_NUMBER_ID || ''
    if (!token || !phoneId) return demoSendResult('whatsapp')

    const body: Record<string, unknown> = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: message.to,
    }
    if (message.template) {
      body.type = 'template'
      body.template = {
        name: message.template.name,
        language: { code: message.template.language },
        components: [
          {
            type: 'body',
            parameters: Object.entries(message.template.variables).map(([key, value]) => ({
              key,
              value,
            })),
          },
        ],
      }
    } else if (message.attachments?.[0]) {
      const attachment = message.attachments[0]
      const type = attachment.mimeType.startsWith('image/')
        ? 'image'
        : attachment.mimeType.startsWith('audio/')
          ? 'audio'
          : 'document'
      body.type = type
      body[type] = { link: attachment.url, caption: message.text }
    } else {
      body.type = 'text'
      body.text = { body: message.text ?? '' }
    }

    const response = await fetch(`${GRAPH}/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`WhatsApp Graph respondió ${response.status}`)
    const data = asRecord(await response.json().catch(() => ({})))
    const sentId = asString(asArray(data.messages)[0] && asRecord(asArray(data.messages)[0]).id)
    return {
      externalMessageId: sentId ?? `whatsapp-${Date.now()}`,
      sentAt: new Date(),
      status: 'SENT',
    }
  },

  getSetupInfo(ctx) {
    return buildSetupInfo('WHATSAPP', ctx, {
      verificationToken: ctx.integration?.credentials.verifyToken || process.env.WHATSAPP_VERIFY_TOKEN,
      requiredScopes: ['whatsapp_business_messaging', 'whatsapp_business_management'],
      extraInstructions: [
        'Pega la URL de webhook en App Dashboard y suscribe el campo messages.',
        'El challenge GET debe usar el mismo verify token configurado arriba.',
      ],
    })
  },

  async healthCheck(integration) {
    if (isDemo(integration, ['accessToken'])) return demoHealth()
    const token = integration.credentials.accessToken
    const phoneId = integration.credentials.phoneNumberId || integration.identifier
    return probe(
      `${GRAPH}/${phoneId}?fields=verified_name`,
      { Authorization: `Bearer ${token}` },
      'Número de WhatsApp verificado',
    )
  },
}
