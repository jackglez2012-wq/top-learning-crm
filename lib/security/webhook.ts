/**
 * Verificación de firmas de webhooks con node:crypto + timingSafeEqual.
 * Todas las comparaciones de secretos son de tiempo constante y NUNCA se loguean.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

export type HeaderBag = Record<string, string | string[] | undefined>

export function getHeaderValue(headers: HeaderBag, name: string): string | undefined {
  const wanted = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== wanted) continue
    if (typeof value === 'string') return value
    if (Array.isArray(value)) return value[0]
  }
  return undefined
}

export function getQueryValue(query: HeaderBag, name: string): string | undefined {
  const value = query[name]
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value[0]
  return undefined
}

/** Comparación de tiempo constante. Longitudes distintas => false sin filtrar. */
export function safeEqual(left: string, right: string): boolean {
  if (!left || !right) return false
  const a = Buffer.from(left, 'utf8')
  const b = Buffer.from(right, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function hmac(secret: string, data: string, algorithm: 'sha256' | 'sha1'): Buffer {
  return createHmac(algorithm, secret).update(data, 'utf8').digest()
}

/** Meta (WhatsApp / Instagram / Messenger): `X-Hub-Signature-256: sha256=<hex>`. */
export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  appSecret: string,
): boolean {
  if (!signatureHeader || !appSecret) return false
  const received = signatureHeader.toLowerCase().startsWith('sha256=')
    ? signatureHeader.slice(7)
    : signatureHeader
  const expected = hmac(appSecret, rawBody, 'sha256').toString('hex')
  return safeEqual(received.toLowerCase(), expected)
}

/** Telegram: el bot envía el `secret_token` configurado en setWebhook. */
export function verifyTelegramSecret(
  headerValue: string | undefined,
  secret: string,
): boolean {
  if (!headerValue || !secret) return false
  return safeEqual(headerValue, secret)
}

/** LINE: `X-Line-Signature: base64(HMAC-SHA256(rawBody, channelSecret))`. */
export function verifyLineSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  channelSecret: string,
): boolean {
  if (!signatureHeader || !channelSecret) return false
  return safeEqual(signatureHeader, hmac(channelSecret, rawBody, 'sha256').toString('base64'))
}

/**
 * Email (Resend/Postmark/webhook propio): HMAC-SHA256 del raw body con secreto
 * propio. Acepta `sha256=<hex>`, hex puro o base64.
 */
export function verifyEmailSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) return false
  const received = signatureHeader.toLowerCase().startsWith('sha256=')
    ? signatureHeader.slice(7)
    : signatureHeader
  const digest = hmac(secret, rawBody, 'sha256')
  return safeEqual(received, digest.toString('hex')) || safeEqual(received, digest.toString('base64'))
}

/**
 * Twilio: `X-Twilio-Signature = base64(HMAC-SHA1(url + paramsOrdenados, authToken))`.
 *
 * La URL debe ser la EXACTA que recibió Twilio (incluido el query string) y se
 * deben pasar TODOS los parámetros del body; Twilio añade parámetros nuevos sin
 * avisar. No se implementa dedupe aquí: la idempotencia la garantiza el UNIQUE
 * (integrationId, externalId) de `Message`.
 *
 * Si no se puede replicar la URL exacta (p. ej. detrás de un proxy que reescribe
 * Host), los adaptadores SMS/Voice aceptan como fallback el `webhookToken` propio
 * SOLO en modo demo (sin authToken) o en desarrollo; queda documentado en cada
 * adapter. En producción con authToken configurado se exige la firma.
 */
export function verifyTwilioSignature(
  url: string,
  params: Record<string, string>,
  signatureHeader: string | undefined,
  authToken: string,
): boolean {
  if (!signatureHeader || !authToken || !url) return false
  const sorted = Object.keys(params).sort()
  const data = sorted.reduce((acc, key) => acc + key + (params[key] ?? ''), url)
  const expected = hmac(authToken, data, 'sha1').toString('base64')
  return safeEqual(signatureHeader, expected)
}

/** Token propio en la URL (`?token=<webhookToken>`), modo demo. */
export function verifyOwnToken(token: string | undefined, webhookToken: string | undefined): boolean {
  if (!token || !webhookToken) return false
  return safeEqual(token, webhookToken)
}

/**
 * Protección anti-replay best-effort en memoria (10 min por defecto).
 * En serverless multi-instancia no es compartida: la fuente de verdad es el
 * UNIQUE de `Message`. Se exporta para tests / usos opcionales.
 */
const seen = new Map<string, number>()
let lastSweep = 0

export function isReplay(key: string, ttlSeconds = 600): boolean {
  const now = Date.now()
  if (now - lastSweep > ttlSeconds * 1000) {
    for (const [id, at] of seen) if (now - at > ttlSeconds * 1000) seen.delete(id)
    lastSweep = now
  }
  const at = seen.get(key)
  if (at !== undefined && now - at <= ttlSeconds * 1000) return true
  seen.set(key, now)
  return false
}

/** Firma un payload saliente con HMAC-SHA256 para que n8n pueda verificarlo. */
export function signWebhookPayload(rawBody: string, secret: string): string {
  return `sha256=${hmac(secret, rawBody, 'sha256').toString('hex')}`
}

/** Verifica la cabecera X-Conversa-Signature de un callback entrante. */
export function verifyWebhookSignature(rawBody: string, signature: string | undefined, secret: string): boolean {
  if (!signature || !secret) return false
  return safeEqual(signature, signWebhookPayload(rawBody, secret))
}
