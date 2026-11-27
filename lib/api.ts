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

/** Envuelve un Route Handler y convierte errores conocidos al formato { error }. */
export function withErrors<T extends unknown[]>(
  handler: (...args: T) => Promise<Response>,
): (...args: T) => Promise<Response> {
  return async (...args: T) => {
    try {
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
      const message = error instanceof Error ? error.message : 'Error inesperado'
      console.error('[api]', message)
      return apiError('INTERNAL_ERROR', message, 500)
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
