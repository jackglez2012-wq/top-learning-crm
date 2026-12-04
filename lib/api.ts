import { ZodError, type ZodType } from 'zod'
import { apiError } from '@/lib/utils'

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'HTTP_ERROR',
  ) {
    super(message)
  }
}

const PUBLIC_API_PATHS = [
  '/api/auth/',
  '/api/health',
  '/api/webhooks/',
  '/api/cron/',
  '/api/jobs/',
  '/api/stream',
  '/api/n8n/',
]

/**
 * Envuelve un Route Handler y convierte errores conocidos al formato { error }.
 * Además, las rutas /api protegidas devuelven 401 JSON (no un redirect HTML)
 * cuando no hay cookie de sesión: así los clientes y n8n reciben errores claros.
 */
export function withErrors<T extends unknown[]>(
  handler: (...args: T) => Promise<Response>,
): (...args: T) => Promise<Response> {
  return async (...args: T) => {
    try {
      const request = args[0]
      if (request instanceof Request) {
        const path = new URL(request.url).pathname
        const isProtectedApi = path.startsWith('/api/') && !PUBLIC_API_PATHS.some((p) => path.startsWith(p))
        if (isProtectedApi && !request.headers.get('cookie')?.includes('conversa_session=')) {
          return apiError('UNAUTHORIZED', 'Sesión requerida', 401)
        }
      }
      return await handler(...args)
    } catch (error) {
      // Next.js usa excepciones especiales para redirect()/notFound(): hay que propagarlas.
      if (typeof error === 'object' && error !== null && 'digest' in error) throw error
      if (error instanceof ZodError) {
        return apiError('VALIDATION_ERROR', error.issues.map((i) => i.message).join('; '), 400)
      }
      if (error instanceof HttpError) {
        return apiError(error.code, error.message, error.status)
      }
      if (error instanceof Response) return error
      console.error('[api]', error)
      return apiError('INTERNAL_ERROR', 'Error interno del servidor', 500)
    }
  }
}

/** Parsea y valida el body JSON de una request con un esquema Zod. */
export async function readJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    throw new ZodError([
      { code: 'custom', path: [], message: 'El cuerpo de la petición debe ser JSON válido' },
    ])
  }
  return schema.parse(raw)
}
