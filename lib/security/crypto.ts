/**
 * Cifrado de credenciales en reposo (AES-256-GCM).
 *
 * Formato guardado en `ChannelIntegration.credentials` (Json):
 *   { v: 1, ciphertext: <base64>, iv: <base64>, authTag: <base64> }
 *
 * Desarrollo sin ENCRYPTION_KEY: se guarda `{ v: 0, ...credenciales }` en claro
 * para poder inspeccionar la BD local. En producción NUNCA se devuelven valores
 * en claro; si falta la clave se usa una clave de desarrollo DOCUMENTADA con
 * un aviso (sin secretos en logs) para no romper entornos de demo.
 *
 * La clave de desarrollo es SHA-256 de la frase fija
 * "conversa-crm-development-only-key-change-me-in-production". NO es segura:
 * genera siempre ENCRYPTION_KEY real en producción (base64 de 32 bytes, p. ej.
 * `openssl rand -base64 32`).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

export interface EncryptedCredentials {
  v: 1
  ciphertext: string
  iv: string
  authTag: string
}

export interface PlainCredentials {
  v: 0
  [key: string]: string | number
}

export type StoredCredentials = EncryptedCredentials | PlainCredentials

const DEV_KEY_PHRASE = 'conversa-crm-development-only-key-change-me-in-production'
const DEV_KEY = createHash('sha256').update(DEV_KEY_PHRASE).digest()

let cachedKey: { key: Buffer; fromEnv: boolean } | undefined

function loadKey(): { key: Buffer; fromEnv: boolean } {
  if (cachedKey) return cachedKey
  const raw = process.env.ENCRYPTION_KEY
  if (raw) {
    try {
      const decoded = Buffer.from(raw, 'base64')
      if (decoded.length === 32) {
        cachedKey = { key: decoded, fromEnv: true }
        return cachedKey
      }
    } catch {
      // Se cae al modo desarrollo; no loguear el valor de la variable.
    }
  }
  if (process.env.NODE_ENV === 'production') {
    // Nunca guardar credenciales con una clave pública en producción.
    throw new Error('ENCRYPTION_KEY ausente o inválida: se requieren 32 bytes en base64')
  }
  cachedKey = { key: DEV_KEY, fromEnv: false }
  return cachedKey
}

function plainValues(value: unknown): Record<string, string> {
  const result: Record<string, string> = {}
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return result
  for (const [key, entry] of Object.entries(value)) {
    if (key === 'v') continue
    if (typeof entry === 'string') result[key] = entry
    else if (typeof entry === 'number' || typeof entry === 'boolean') result[key] = String(entry)
  }
  return result
}

/** Cifra un objeto de credenciales. Nunca lanza por valores vacíos. */
export async function encryptCredentials(
  obj: Record<string, string>,
): Promise<StoredCredentials> {
  const { key, fromEnv } = loadKey()
  const values = plainValues(obj)

  // Modo desarrollo sin clave configurada: valores en claro (documentado arriba).
  if (!fromEnv && process.env.NODE_ENV !== 'production') {
    return { v: 0, ...values }
  }

  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(values), 'utf8'),
    cipher.final(),
  ])

  return {
    v: 1,
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
  }
}

/** Descifra el Json guardado. Formatos desconocidos → objeto vacío, nunca excepción. */
export async function decryptCredentials(value: unknown): Promise<Record<string, string>> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {}
  const record = value as Record<string, unknown>

  if (record.v === 0 || record.v === undefined) {
    if (process.env.NODE_ENV === 'production') {
      // Los valores en claro solo se admiten en desarrollo.
      return {}
    }
    return plainValues(record)
  }

  if (record.v !== 1) return {}

  const ciphertext = record.ciphertext
  const iv = record.iv
  const authTag = record.authTag
  if (
    typeof ciphertext !== 'string' ||
    typeof iv !== 'string' ||
    typeof authTag !== 'string'
  ) {
    return {}
  }

  try {
    const { key } = loadKey()
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'))
    decipher.setAuthTag(Buffer.from(authTag, 'base64'))
    const clear = Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8')
    return plainValues(JSON.parse(clear) as unknown)
  } catch {
    // AuthTag inválido / clave rotada: no filtrar detalles ni secretos.
    return {}
  }
}
