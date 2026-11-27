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

/** Facebook Messenger: Send API de Page + webhook con firma de Meta. */
export const messengerAdapter: ChannelAdapter = {
  channel: 'MESSENGER',

  verifyWebhook(envelope, integration) {
    const secret = integration.credentials.appSecret || process.env.META_APP_SECRET || ''
    if (!secret) return verifyDemoToken(envelope, integration)
    const header = envelope.headers['x-hub-signature-256']
    const signature = Array.isArray(header) ? header[0] : header
    if (!verifyMetaSignature(envelope.rawBody, signature, secret)) {
      return { ok: false, reason: 'Firma X-Hub-Signature-256 inválida' }
    }
    return { ok: true, integrationId: integration.id }
  },

  normalizeInbound(envelope) {
    const payload = parseJsonObject(envelope.rawBody)
    const out: NormalizedInbound[] = []

    for (const entry of asArray(payload.entry)) {
      for (const item of asArray(asRecord(entry).messaging)) {
        const event = asRecord(item)
        const message = asRecord(event.message)
        const postback = asRecord(event.postback)
        // `message_deliveries`, `message_reads` y `is_echo` se ignoran: son
        // estados o mensajes propios, no conversaciones entrantes nuevas.
        if (event.is_echo === true) continue
        const id = asString(message.mid) ?? asString(postback.mid)
        const senderId = asString(asRecord(event.sender).id)
        if (!id || !senderId) continue
        if (!message.text && !message.attachments && !postback.payload) continue

        const url = asString(asRecord(asRecord(asArray(message.attachments)[0]).payload).url)
        out.push({
          externalMessageId: id,
          externalConversationId: senderId, // PSID
          externalSenderId: senderId,
          direction: 'INBOUND',
          text: asString(message.text) ?? asString(postback.payload),
          attachments: url ? [{ url, mimeType: 'application/octet-stream' }] : undefined,
          sentAt: dateFrom(event.timestamp, 'ms'),
          raw: { id, senderId, type: message.type ? asString(message.type) : 'postback' },
        })
      }
    }
    return out
  },

  async sendMessage(message, integration) {
    const token = integration.credentials.accessToken || process.env.META_PAGE_ACCESS_TOKEN || ''
    const pageId = integration.credentials.pageId || integration.identifier || process.env.MESSENGER_PAGE_ID || ''
    if (!token || !pageId) return demoSendResult('messenger')

    const response = await fetch(`${GRAPH}/${pageId}/messages?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: message.to },
        messaging_type: 'RESPONSE',
        message: { text: message.text ?? '' },
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`Messenger Send API respondió ${response.status}`)
    const data = asRecord(await response.json().catch(() => ({})))
    return {
      externalMessageId: asString(data.message_id) ?? `messenger-${Date.now()}`,
      sentAt: new Date(),
      status: 'SENT',
    }
  },

  getSetupInfo(ctx) {
    return buildSetupInfo('MESSENGER', ctx, {
      verificationToken: ctx.integration?.credentials.verifyToken || process.env.WHATSAPP_VERIFY_TOKEN,
      requiredScopes: ['pages_messaging', 'pages_manage_metadata'],
      extraInstructions: ['Suscribe la Page al campo messages en App Dashboard.'],
    })
  },

  async healthCheck(integration) {
    if (isDemo(integration, ['accessToken'])) return demoHealth()
    const token = integration.credentials.accessToken
    const pageId = integration.credentials.pageId || integration.identifier
    return probe(`${GRAPH}/${pageId}?fields=name`, { Authorization: `Bearer ${token}` }, 'Página accesible')
  },
}
