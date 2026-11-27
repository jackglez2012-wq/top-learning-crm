import type { ChannelAdapter, NormalizedInbound } from '../types'
import {
  buildSetupInfo,
  demoHealth,
  demoSendResult,
  isDemo,
  parseForm,
  probe,
  twilioRequestUrl,
} from '../shared'
import { safeEqual, verifyTwilioSignature } from '@/lib/security/webhook'

const TWILIO = 'https://api.twilio.com/2010-04-01/Accounts'

function basicAuth(sid: string, token: string): string {
  return `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`
}

/** Voz de Twilio: llamadas entrantes, grabación/transcripción y Calls.json. */
export const voiceAdapter: ChannelAdapter = {
  channel: 'VOICE',

  verifyWebhook(envelope, integration) {
    const authToken = integration.credentials.authToken || process.env.VOICE_AUTH_TOKEN || process.env.TWILIO_AUTH_TOKEN || ''
    if (!authToken) {
      // Modo DEMO: token propio de la URL (ver sms/adapter.ts para el detalle).
      const token = Array.isArray(envelope.query.token) ? envelope.query.token[0] : envelope.query.token
      if (integration.webhookToken && safeEqual(token ?? '', integration.webhookToken)) {
        return { ok: true, integrationId: integration.id }
      }
      return { ok: false, reason: 'Token de webhook inválido (modo demo)' }
    }
    const signature = envelope.headers['x-twilio-signature']
    const value = Array.isArray(signature) ? signature[0] : signature
    if (!verifyTwilioSignature(
      twilioRequestUrl(envelope, '/api/webhooks/voice'),
      parseForm(envelope.rawBody),
      value,
      authToken,
    )) {
      return { ok: false, reason: 'X-Twilio-Signature inválida' }
    }
    return { ok: true, integrationId: integration.id }
  },

  normalizeInbound(envelope) {
    const form = parseForm(envelope.rawBody)
    // Solo llamadas entrantes: los callbacks de estado de salientes se ignoran.
    if (!form.CallSid || !form.Direction?.toLowerCase().startsWith('inbound')) return []
    const statusOnly = ['completed', 'no-answer', 'busy', 'failed'].includes(
      (form.CallStatus ?? '').toLowerCase(),
    )
    if (statusOnly && !form.TranscriptionText && !form.RecordingUrl) return []

    const from = form.From?.startsWith('+') ? form.From : `+${form.From ?? ''}`
    return [
      {
        externalMessageId: form.CallSid,
        externalConversationId: from,
        externalSenderId: from,
        direction: 'INBOUND',
        text: form.TranscriptionText || 'Llamada entrante',
        attachments: form.RecordingUrl
          ? [{ url: form.RecordingUrl, mimeType: 'audio/wav', name: 'grabacion.wav' }]
          : undefined,
        sentAt: new Date(),
        raw: {
          callSid: form.CallSid,
          to: form.To,
          callStatus: form.CallStatus,
          direction: form.Direction,
        },
      } satisfies NormalizedInbound,
    ]
  },

  async sendMessage(message, integration) {
    const sid = integration.credentials.accountSid || process.env.VOICE_ACCOUNT_SID || process.env.TWILIO_ACCOUNT_SID || ''
    const token = integration.credentials.authToken || process.env.VOICE_AUTH_TOKEN || process.env.TWILIO_AUTH_TOKEN || ''
    const from = integration.credentials.fromNumber || integration.identifier || process.env.VOICE_FROM_NUMBER || ''
    if (!sid || !token || !from) return demoSendResult('voice')

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')
    const twimlUrl =
      String(integration.config.twimlUrl ?? '') ||
      `${appUrl}/api/webhooks/voice?token=${integration.webhookToken ?? ''}&twiml=1&say=${encodeURIComponent(message.text ?? '')}`

    const body = new URLSearchParams()
    body.set('To', message.to.startsWith('+') ? message.to : `+${message.to}`)
    body.set('From', from)
    body.set('Url', twimlUrl)
    const response = await fetch(`${TWILIO}/${sid}/Calls.json`, {
      method: 'POST',
      headers: { Authorization: basicAuth(sid, token), 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`Twilio Calls API respondió ${response.status}`)
    const data = (await response.json().catch(() => ({}))) as { sid?: string }
    return {
      externalMessageId: data.sid ?? `voice-${Date.now()}`,
      sentAt: new Date(),
      status: 'SENT',
    }
  },

  getSetupInfo(ctx) {
    return buildSetupInfo('VOICE', ctx, {
      extraInstructions: [
        'Apunta el webhook de voz entrante de tu número a esta URL.',
        'Para llamadas salientes puedes definir config.twimlUrl con tu TwiML.',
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
