/**
 * Utilidades internas compartidas por los 8 adaptadores. No contienen lógica de
 * proveedor: solo conversiones defensivas (nunca `any`) y helpers de modo demo.
 */
import { randomUUID } from 'node:crypto'
import { CHANNEL_MAP, type ChannelId } from '@/lib/constants'
import {
  getHeaderValue,
  getQueryValue,
  safeEqual,
} from '@/lib/security/webhook'
import type {
  HealthResult,
  InboundEnvelope,
  IntegrationSnapshot,
  NormalizedAttachment,
  SendResult,
  SetupInfo,
  VerificationResult,
} from './types'

export function asRecord(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as Record<string, unknown>
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

/** Acepta string | number | boolean y descarta el resto. Nunca devuelve `any`. */
export function asString(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return undefined
}

export function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value)
  return undefined
}

export function header(envelope: InboundEnvelope, name: string): string | undefined {
  return getHeaderValue(envelope.headers, name)
}

export function query(envelope: InboundEnvelope, name: string): string | undefined {
  return getQueryValue(envelope.query, name)
}

export function parseJsonObject(raw: string): Record<string, unknown> {
  try {
    return asRecord(JSON.parse(raw) as unknown)
  } catch {
    return {}
  }
}

export function parseForm(raw: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, value] of new URLSearchParams(raw).entries()) result[key] = value
  return result
}

/** Fechas de proveedor: segundos (Meta/Telegram) o milisegundos (Messenger/LINE). */
export function dateFrom(value: unknown, unit: 's' | 'ms' = 'ms'): Date | undefined {
  const raw = asNumber(value)
  if (raw === undefined) return undefined
  const millis = unit === 's' ? raw * 1000 : raw
  const date = new Date(millis)
  return Number.isNaN(date.getTime()) ? undefined : date
}

/** true cuando NO hay ninguna credencial necesaria: el adaptador entra en modo DEMO. */
export function isDemo(integration: IntegrationSnapshot, requiredKeys: string[]): boolean {
  return requiredKeys.every((key) => !integration.credentials[key]?.trim())
}

/** En modo DEMO (sin secretos del proveedor) basta el token propio de la URL. */
export function verifyDemoToken(
  envelope: InboundEnvelope,
  integration: IntegrationSnapshot,
): VerificationResult {
  const token = query(envelope, 'token')
  if (!integration.webhookToken || !token || !safeEqual(token, integration.webhookToken)) {
    return { ok: false, reason: 'Token de webhook inválido (modo demo)' }
  }
  return { ok: true, integrationId: integration.id }
}

export function demoSendResult(prefix: string): SendResult {
  return {
    externalMessageId: `demo-${prefix}-${randomUUID()}`,
    sentAt: new Date(),
    status: 'QUEUED',
  }
}

export function demoHealth(detail = 'Credenciales no configuradas: modo DEMO'): HealthResult {
  return { ok: false, detail, checkedAt: new Date() }
}

/** Realiza una llamada ligera y devuelve HealthResult sin lanzar nunca. */
export async function probe(
  url: string,
  headers: Record<string, string> = {},
  okDetail = 'Conexión verificada',
): Promise<HealthResult> {
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    })
    if (response.ok) return { ok: true, detail: okDetail, checkedAt: new Date() }
    return {
      ok: false,
      detail: `El proveedor respondió ${response.status}`,
      checkedAt: new Date(),
    }
  } catch {
    // No incluir la URL: puede contener tokens (Telegram) en la ruta.
    return { ok: false, detail: 'No se pudo contactar con el proveedor', checkedAt: new Date() }
  }
}

export function buildSetupInfo(
  channel: ChannelId,
  ctx: { appUrl: string; integration?: IntegrationSnapshot },
  options: {
    verificationToken?: string
    requiredScopes?: string[]
    extraInstructions?: string[]
  } = {},
): SetupInfo {
  const def = CHANNEL_MAP[channel]
  const token = ctx.integration?.webhookToken ?? 'TU_TOKEN_DE_WEBHOOK'
  const appUrl = ctx.appUrl.replace(/\/$/, '')

  return {
    channel,
    webhookUrl: `${appUrl}/api/webhooks/${channel.toLowerCase()}?token=${token}`,
    verificationToken: options.verificationToken ?? ctx.integration?.credentials.verifyToken,
    requiredScopes: options.requiredScopes,
    fields: def.fields.map((field) => ({
      key: field.key,
      label: field.label,
      type: field.type,
      required: field.required,
      help: field.help,
    })),
    instructions: [
      ...def.steps.map((step, index) => ({ step: `Paso ${index + 1}`, detail: step })),
      ...(options.extraInstructions ?? []).map((detail, index) => ({
        step: `Paso ${def.steps.length + index + 1}`,
        detail,
      })),
    ],
    docsUrl: def.docsUrl,
    testable: true,
  }
}

/** URL exacta recibida por Twilio: forma parte del material firmado. */
export function twilioRequestUrl(envelope: InboundEnvelope, path: string): string {
  if (envelope.requestUrl) return envelope.requestUrl
  const host = header(envelope, 'x-forwarded-host') ?? header(envelope, 'host') ?? 'localhost'
  const proto = header(envelope, 'x-forwarded-proto') ?? 'https'
  const token = query(envelope, 'token') ?? ''
  return `${proto}://${host}${path}?token=${encodeURIComponent(token)}`
}

/** Adjuntos de proveedores que entregan una URL directa. */
export function attachmentFrom(value: unknown, fallbackMime = 'application/octet-stream'): NormalizedAttachment | undefined {
  const record = asRecord(value)
  const url = asString(record.url) ?? asString(record.uri)
  if (!url) return undefined
  return {
    url,
    mimeType: asString(record.mimeType) ?? asString(record.content_type) ?? fallbackMime,
    name: asString(record.name) ?? asString(record.filename),
    size: asNumber(record.size) ?? asNumber(record.content_length),
  }
}
