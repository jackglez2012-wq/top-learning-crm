/**
 * Limitación de solicitudes best-effort en memoria.
 * En Vercel multi-instancia no es global: para producción usa un store externo
 * (Upstash/RateLimit) o un gateway. Aun así evita picos accidentales por instancia.
 */
interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}

export function rateLimit(key: string, max = 60, windowMs = 60_000): RateLimitResult {
  const now = Date.now()
  const current = buckets.get(key)
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, remaining: max - 1, retryAfterSeconds: 0 }
  }
  current.count += 1
  if (current.count > max) {
    return { allowed: false, remaining: 0, retryAfterSeconds: Math.ceil((current.resetAt - now) / 1000) }
  }
  return { allowed: true, remaining: max - current.count, retryAfterSeconds: 0 }
}

export function clientKey(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  )
}
