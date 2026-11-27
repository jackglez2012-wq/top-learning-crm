/**
 * Contrato público de los adaptadores de canal. El core (webhook, inbox, IA)
 * conoce SOLAMENTE estos tipos; nunca importa código específico de un proveedor.
 *
 * Nota: el esquema Prisma modela los "enums" como String, por lo que no existe
 * el tipo generado `Channel` de @prisma/client. Usamos `ChannelId` (la unión
 * literal de '@/lib/constants'), que es el mismo conjunto de valores.
 */
import type { ChannelId } from '@/lib/constants'

export type Channel = ChannelId

/** Vista desencriptada, en memoria, de una integración. NUNCA loguear `credentials`. */
export interface IntegrationSnapshot {
  id: string
  workspaceId: string
  channel: Channel
  name: string
  identifier: string
  credentials: Record<string, string>
  config: Record<string, unknown>
  /** Extensión aditiva: necesario para construir la URL de webhook en getSetupInfo(). */
  webhookToken?: string
}

/** Datos de la request entrante. `rawBody` son los bytes exactos (imprescindible para HMAC). */
export interface InboundEnvelope {
  workspaceId: string
  integrationId: string
  channel: Channel
  rawBody: string
  headers: Record<string, string | string[] | undefined>
  query: Record<string, string | string[] | undefined>
  /**
   * Extensión aditiva: URL exacta de la request. Twilio firma URL + parámetros,
   * por lo que el adaptador SMS/Voice la necesita para verificar X-Twilio-Signature.
   */
  requestUrl?: string
}

export interface NormalizedAttachment {
  url: string
  mimeType: string
  name?: string
  size?: number
}

export interface NormalizedInbound {
  /** Clave de idempotencia (message.id, mid, MessageSid, update_id, ...). */
  externalMessageId: string
  /** Hilo/chat del proveedor: clave de Conversation(integrationId, externalId). */
  externalConversationId: string
  /** ID con el que se responde al contacto. */
  externalSenderId: string
  senderName?: string
  direction: 'INBOUND'
  text?: string
  attachments?: NormalizedAttachment[]
  sentAt?: Date
  /** Subconjunto acotado (sin secretos) del payload del proveedor. */
  raw?: Record<string, unknown>
}

export interface OutboundMessage {
  to: string
  text?: string
  attachments?: NormalizedAttachment[]
  template?: { name: string; language: string; variables: Record<string, string> }
  replyToExternalId?: string
  metadata?: Record<string, unknown>
}

export interface SendResult {
  externalMessageId: string
  sentAt: Date
  status: 'SENT' | 'QUEUED'
  raw?: unknown
}

export interface VerificationResult {
  ok: boolean
  reason?: string
  /** Si la firma/token permite resolver la integración. */
  integrationId?: string
}

export interface SetupField {
  key: string
  label: string
  type: 'text' | 'password' | 'select'
  required: boolean
  help?: string
}

export interface SetupInfo {
  channel: Channel
  webhookUrl: string
  verificationToken?: string
  requiredScopes?: string[]
  fields: SetupField[]
  instructions: { step: string; detail: string }[]
  docsUrl: string
  testable: boolean
}

export interface HealthResult {
  ok: boolean
  detail?: string
  checkedAt: Date
}

/** Interfaz exacta del contrato (opcionales incluidos). */
export interface ChannelAdapter {
  readonly channel: Channel

  /** Convierte 1..N payloads del proveedor a mensajes canónicos. No escribe en DB. */
  normalizeInbound(
    envelope: InboundEnvelope,
    integration: IntegrationSnapshot,
  ): Promise<NormalizedInbound[]> | NormalizedInbound[]

  /** Envía un mensaje al proveedor; sin credenciales simula el envío sin lanzar. */
  sendMessage(message: OutboundMessage, integration: IntegrationSnapshot): Promise<SendResult>

  /** Valida firma/token ANTES de confiar en el body. */
  verifyWebhook(
    envelope: InboundEnvelope,
    integration: IntegrationSnapshot,
  ): Promise<VerificationResult> | VerificationResult

  /** Datos para la UI: URL copiable, campos, scopes e instrucciones. */
  getSetupInfo(ctx: { appUrl: string; integration?: IntegrationSnapshot }): SetupInfo

  healthCheck?(integration: IntegrationSnapshot): Promise<HealthResult>
  markAsRead?(externalMessageId: string, integration: IntegrationSnapshot): Promise<void>
  fetchAttachment?(url: string, integration: IntegrationSnapshot): Promise<Buffer>
}
