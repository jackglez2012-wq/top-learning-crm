import type { ChannelAdapter, NormalizedInbound, NormalizedAttachment } from '../types'
import {
  buildSetupInfo,
  demoHealth,
  demoSendResult,
  header,
  isDemo,
  parseForm,
  probe,
  query,
  twilioRequestUrl,
  verifyDemoToken,
} from '../shared'
import { verifyOwnToken, verifyTwilioSignature } from '@/lib/security/webhook'

const TWILIO = 'https://api.twilio.com/2010-04-01/Accounts'

function basicAuth(sid: string, token: string): string {
  return `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`
}

/** SMS de Twilio: firma X-Twilio-Signature (HMAC-SHA1) y Messages.json. */
export const smsAdapter: ChannelAdapter = {
  channel: 'SMS',

  verifyWebhook(envelope, integration) {
    const authToken = integration.credentials.authToken || process.env.SMS_AUTH_TOKEN || process.env.TWILIO_AUTH_TOKEN || ''
    if (!authToken) return verifyDemoToken(envelope, integration)
    const params = parseForm(envelope.rawBody)
    const url = twilioRequestUrl(envelope, '/api/webhooks/sms')
    const signature = header(envelope, 'x-twilio-signature')
    if (verifyTwilioSignature(url, params, signature, authToken)) {
      return { ok: true, integrationId: integration.id }
    }
    // Fallback documentado: si un proxy reescribe Host/URL no podemos replicar
    // exactamente el material firmado; en desarrollo aceptamos nuestro token.
    // En producción con AuthToken configurado SIEMPRE se exige la firma.
    if (
      process.env.NODE_ENV !== 'production' &&
      verifyOwnToken(query(envelope, 'token'), integration.webhookToken)
    ) {
      return { ok: true, reason: 'Token propio (fallback de desarrollo)', integrationId: integration.id }
    }
    return { ok: false, reason: 'X-Twilio-Signature inválida' }
  },

  normalizeInbound(envelope) {
    const form = parseForm(envelope.rawBody)
    // Status callbacks (delivered/failed) no son mensajes: se ignoran.
    if (form.MessageStatus && !form.Body) return []
    if (!form.MessageSid || !form.From) return []

    const attachments: NormalizedAttachment[] = []
    const count = Number(form.NumMedia ?? '0')
    for (let index = 0; index < Math.min(count, 10); index += 1) {
      const url = form[`MediaUrl${index}`]
      if (url) {
        attachments.push({
          url,
          mimeType: form[`MediaContentType${index}`] ?? 'application/octet-stream',
        })
      }
    }

    const from = form.From.startsWith('+') ? form.From : `+${form.From}`
    const result: NormalizedInbound[] = [
      {
        externalMessageId: form.MessageSid,
        externalConversationId: from,
        externalSenderId: from,
        direction: 'INBOUND',
        text: form.Body,
        attachments: attachments.length ? attachments : undefined,
        sentAt: new Date(),
        raw: {
          messageSid: form.MessageSid,
          to: form.To,
          numSegments: form.NumSegments,
        },
      },
    ]
    return result
  },

  async sendMessage(message, integration) {
    const sid = integration.credentials.accountSid || process.env.SMS_ACCOUNT_SID || process.env.TWILIO_ACCOUNT_SID || ''
    const token = integration.credentials.authToken || process.env.SMS_AUTH_TOKEN || process.env.TWILIO_AUTH_TOKEN || ''
    const from = integration.credentials.fromNumber || integration.identifier || process.env.SMS_FROM_NUMBER || ''
    if (!sid || !token || !from) return demoSendResult('sms')

    const body = new URLSearchParams()
    body.set('To', message.to.startsWith('+') ? message.to : `+${message.to}`)
    body.set('From', from)
    body.set('Body', message.text ?? '')
    const response = await fetch(`${TWILIO}/${sid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: basicAuth(sid, token), 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`Twilio Messages API respondió ${response.status}`)
    const data = (await response.json().catch(() => ({}))) as { sid?: string }
    return {
      externalMessageId: data.sid ?? `sms-${Date.now()}`,
      sentAt: new Date(),
      status: 'SENT',
    }
  },

  getSetupInfo(ctx) {
    return buildSetupInfo('SMS', ctx, {
      extraInstructions: [
        'Configura el webhook de mensajería entrante con la URL de esta pantalla.',
        'Usa números E.164 y registra A2P 10DLC si envías a EE. UU.',
      ],
    })
  },

  async healthCheck(integration) {
    if (isDemo(integration, ['accountSid', 'authToken'])) return demoHealth()
    const sid = integration.credentials.accountSid
    const token = integration.credentials.authToken
    return probe(
      `${TWILIO}/${sid}.json`,
      { Authorization: basicAuth(sid, token) },
      'Cuenta de Twilio accesible',
    )
  },
}
