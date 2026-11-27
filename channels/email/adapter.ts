import type { ChannelAdapter, NormalizedInbound, NormalizedAttachment } from '../types'
import {
  asArray,
  asRecord,
  asString,
  buildSetupInfo,
  demoHealth,
  demoSendResult,
  isDemo,
  parseJsonObject,
  probe,
  verifyDemoToken,
} from '../shared'
import { verifyEmailSignature } from '@/lib/security/webhook'

/** Extrae "Nombre <correo@dominio>" → { name, email }. */
function parseAddress(value: unknown): { name?: string; email: string } | undefined {
  const raw = asString(value)
  if (!raw) return undefined
  const match = /^(.*?)<\s*([^>]+)\s*>$/.exec(raw.trim())
  const email = (match?.[2] ?? raw).trim().toLowerCase()
  if (!email || !email.includes('@')) return undefined
  const name = match?.[1]?.trim().replace(/^"|"$/g, '')
  return { email, name: name || undefined }
}

function attachmentsFrom(value: unknown): NormalizedAttachment[] {
  const result: NormalizedAttachment[] = []
  for (const item of asArray(value)) {
    const record = asRecord(item)
    const url = asString(record.url)
    if (!url) continue
    result.push({
      url,
      mimeType: asString(record.content_type) ?? asString(record.contentType) ?? 'application/octet-stream',
      name: asString(record.filename) ?? asString(record.name),
      size: asString(record.size) ? Number(asString(record.size)) : undefined,
    })
  }
  return result
}

/** RFC 2822 mínimo, codificado en base64url como exige Gmail API. */
function mimeRaw(from: string, to: string, subject: string, text: string): string {
  const encodeHeader = (value: string) =>
    /^[\x20-\x7e]*$/.test(value)
      ? value
      : `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`
  const message = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodeHeader(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(text, 'utf8').toString('base64'),
  ].join('\r\n')
  return Buffer.from(message, 'utf8').toString('base64url')
}

/** Email: webhook propio (Resend/Postmark) con HMAC, envío por Gmail o Graph. */
export const emailAdapter: ChannelAdapter = {
  channel: 'EMAIL',

  verifyWebhook(envelope, integration) {
    const secret = integration.credentials.webhookSecret || process.env.EMAIL_WEBHOOK_SECRET || ''
    if (!secret) return verifyDemoToken(envelope, integration)
    const header = envelope.headers['x-webhook-signature']
    const signature = Array.isArray(header) ? header[0] : header
    if (!verifyEmailSignature(envelope.rawBody, signature, secret)) {
      return { ok: false, reason: 'Firma del webhook de email inválida' }
    }
    return { ok: true, integrationId: integration.id }
  },

  normalizeInbound(envelope) {
    const payload = parseJsonObject(envelope.rawBody)
    const out: NormalizedInbound[] = []

    // Auto-responders (vacaciones, out-of-office): nunca abren conversación.
    const headers = asRecord(payload.headers)
    const autoSubmitted = asString(headers['Auto-Submitted']) ?? asString(payload.autoSubmitted)
    if (autoSubmitted && autoSubmitted.toLowerCase() !== 'no') return out

    // Gmail Pub/Sub: solo notificación (emailAddress + historyId). El cuerpo
    // requiere users.history.list / messages.get y se resolvería en un job.
    const pubsub = asRecord(asRecord(payload.message).data)
    if (typeof payload.message === 'object' && Object.keys(pubsub).length) {
      let notification: Record<string, unknown> = {}
      try {
        const decoded = Buffer.from(String(asRecord(payload.message).data ?? ''), 'base64url').toString('utf8')
        notification = asRecord(JSON.parse(decoded) as unknown)
      } catch {
        notification = {}
      }
      const historyId = asString(notification.historyId)
      const emailAddress = asString(notification.emailAddress)
      if (historyId && emailAddress) {
        out.push({
          externalMessageId: `gmail-history:${historyId}`,
          externalConversationId: emailAddress.toLowerCase(),
          externalSenderId: emailAddress.toLowerCase(),
          direction: 'INBOUND',
          text: '',
          sentAt: new Date(),
          raw: { notification: true, emailAddress, historyId },
        })
      }
      return out
    }

    // Resend / webhook genérico
    const data = asRecord(payload.data)
    const isResend = asString(payload.type)?.startsWith('email.') === true
    const isPostmark = asString(payload.RecordType) === 'Inbound'
    const source = isResend ? data : isPostmark ? payload : payload

    const from = parseAddress(
      isPostmark ? payload.From : source.from ?? source.From,
    )
    if (!from) return out

    const id =
      (isPostmark ? asString(payload.MessageID) : undefined) ??
      asString(source.messageId) ??
      asString(source.email_id) ??
      asString(source.id)
    if (!id) return out

    const toRaw = isPostmark ? payload.To : source.to
    const to = Array.isArray(toRaw)
      ? asString(toRaw[0])
      : asString(toRaw)
    const threadId =
      (isPostmark ? asString(payload.InReplyTo) : asString(source.inReplyTo)) ??
      asString(source.threadId) ??
      from.email

    const attachments = attachmentsFrom(isPostmark ? payload.Attachments : source.attachments)
    out.push({
      externalMessageId: id,
      externalConversationId: threadId.toLowerCase(),
      externalSenderId: from.email,
      senderName: from.name,
      direction: 'INBOUND',
      text:
        (isPostmark ? asString(payload.TextBody) : asString(source.text)) ??
        asString(isPostmark ? payload.HtmlBody : source.html),
      attachments: attachments.length ? attachments : undefined,
      sentAt: new Date(),
      raw: {
        id,
        from: from.email,
        to,
        subject: isPostmark ? asString(payload.Subject) : asString(source.subject),
      },
    })
    return out
  },

  async sendMessage(message, integration) {
    const provider = String(integration.credentials.provider ?? integration.config.provider ?? 'gmail').toLowerCase()
    const token = integration.credentials.accessToken || integration.credentials.apiKey || process.env.EMAIL_API_KEY || ''
    const from = integration.credentials.fromAddress || integration.identifier || process.env.EMAIL_FROM_ADDRESS || ''
    if (!token || !from) return demoSendResult('email')

    const subject = asString(message.metadata?.subject) ?? 'Conversa CRM'
    if (provider === 'graph') {
      const response = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            subject,
            body: { contentType: 'Text', content: message.text ?? '' },
            toRecipients: [{ emailAddress: { address: message.to } }],
          },
          saveToSentItems: false,
        }),
        signal: AbortSignal.timeout(10_000),
      })
      // Graph devuelve 202 Accepted; no confirma entrega, solo aceptación.
      if (!response.ok) throw new Error(`Microsoft Graph respondió ${response.status}`)
      return { externalMessageId: `graph-${Date.now()}`, sentAt: new Date(), status: 'SENT' }
    }

    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: mimeRaw(from, message.to, subject, message.text ?? '') }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`Gmail API respondió ${response.status}`)
    const data = asRecord(await response.json().catch(() => ({})))
    return {
      externalMessageId: asString(data.id) ?? `gmail-${Date.now()}`,
      sentAt: new Date(),
      status: 'SENT',
    }
  },

  getSetupInfo(ctx) {
    return buildSetupInfo('EMAIL', ctx, {
      requiredScopes: ['gmail.send', 'gmail.modify'],
      extraInstructions: [
        'Configura SPF, DKIM y DMARC antes de enviar.',
        'El webhook de entrada debe enviar un HMAC con el secreto configurado.',
        'Gmail usa Pub/Sub: el payload solo trae historyId; el cuerpo se obtiene en un job.',
      ],
    })
  },

  async healthCheck(integration) {
    if (isDemo(integration, ['accessToken', 'apiKey'])) return demoHealth()
    const token = integration.credentials.accessToken || integration.credentials.apiKey
    const provider = String(integration.credentials.provider ?? integration.config.provider ?? 'gmail').toLowerCase()
    const url = provider === 'graph'
      ? 'https://graph.microsoft.com/v1.0/me'
      : 'https://gmail.googleapis.com/gmail/v1/users/me/profile'
    return probe(url, { Authorization: `Bearer ${token}` }, 'Buzón accesible')
  },
}
