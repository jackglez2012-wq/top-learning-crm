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
const IG_GRAPH = 'https://graph.instagram.com/v26.0'

/** Instagram Messaging: webhook de Meta, firma compartida y Send API. */
export const instagramAdapter: ChannelAdapter = {
  channel: 'INSTAGRAM',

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
      const entryRecord = asRecord(entry)

      // Vía A (Page vinculada): entry[].messaging[]
      for (const item of asArray(entryRecord.messaging)) {
        const event = asRecord(item)
        const message = asRecord(event.message)
        const postback = asRecord(event.postback)
        const id = asString(message.mid) ?? asString(postback.mid) ?? asString(event.id)
        const senderId = asString(asRecord(event.sender).id)
        // Los mensajes propios (`is_echo`) y los `messaging_seen` no son inbound.
        if (!id || !senderId || event.is_echo === true) continue
        if (!message.text && !message.attachments && !postback.payload) continue

        const attachments = asArray(message.attachments)
          .map((attachment) => {
            const a = asRecord(attachment)
            const url = asString(a.url)
            return url
              ? { url, mimeType: asString(a.type) ?? 'application/octet-stream' }
              : undefined
          })
          .filter((attachment): attachment is NonNullable<typeof attachment> => Boolean(attachment))

        out.push({
          externalMessageId: id,
          externalConversationId: senderId,
          externalSenderId: senderId,
          direction: 'INBOUND',
          text: asString(message.text) ?? asString(postback.payload),
          attachments: attachments.length ? attachments : undefined,
          sentAt: dateFrom(event.timestamp, 'ms'),
          raw: { id, senderId, type: message.type ? asString(message.type) : 'postback' },
        })
      }

      // Vía B (Instagram Login / IG API): entry[].changes[].value.messages[]
      for (const change of asArray(entryRecord.changes)) {
        const value = asRecord(asRecord(change).value)
        for (const item of asArray(value.messages)) {
          const message = asRecord(item)
          const id = asString(message.id)
          const senderId = asString(message.from) ?? asString(message.sender_id)
          if (!id || !senderId || message.is_echo === true) continue
          out.push({
            externalMessageId: id,
            externalConversationId: senderId,
            externalSenderId: senderId,
            direction: 'INBOUND',
            text: asString(asRecord(message.text).body) ?? asString(message.text),
            sentAt: dateFrom(message.timestamp, 's'),
            raw: { id, senderId, type: asString(message.type) },
          })
        }
      }
    }
    return out
  },

  async sendMessage(message, integration) {
    const token = integration.credentials.accessToken || process.env.IG_ACCESS_TOKEN || ''
    const accountId = integration.credentials.accountId || integration.identifier || process.env.INSTAGRAM_ACCOUNT_ID || ''
    if (!token || !accountId) return demoSendResult('instagram')

    // Por defecto usamos Graph vía Facebook Page; con `config.instagramLogin=true`
    // se usa graph.instagram.com (vía B, Instagram Login).
    const useLogin = integration.config.instagramLogin === true
    const url = useLogin
      ? `${IG_GRAPH}/${accountId}/messages`
      : `${GRAPH}/me/messages?access_token=${encodeURIComponent(token)}`
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(useLogin ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        recipient: { id: message.to },
        message: { text: message.text ?? '' },
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`Instagram Send API respondió ${response.status}`)
    const data = asRecord(await response.json().catch(() => ({})))
    return {
      externalMessageId: asString(data.message_id) ?? `instagram-${Date.now()}`,
      sentAt: new Date(),
      status: 'SENT',
    }
  },

  getSetupInfo(ctx) {
    return buildSetupInfo('INSTAGRAM', ctx, {
      verificationToken: ctx.integration?.credentials.verifyToken || process.env.WHATSAPP_VERIFY_TOKEN,
      requiredScopes: ['instagram_manage_messages', 'pages_messaging'],
      extraInstructions: ['Suscribe la cuenta al campo messages y responde en menos de 5 s.'],
    })
  },

  async healthCheck(integration) {
    if (isDemo(integration, ['accessToken'])) return demoHealth()
    const token = integration.credentials.accessToken
    const url = integration.config.instagramLogin === true
      ? `${IG_GRAPH}/me?fields=id,username`
      : `${GRAPH}/me?fields=id,name`
    return probe(url, { Authorization: `Bearer ${token}` }, 'Cuenta de Instagram accesible')
  },
}
