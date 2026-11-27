import { z } from 'zod'

const errorEnvelope = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
})
const dataEnvelope = z.object({ data: z.unknown() })

export class CrmApiError extends Error {}

async function parseResponse<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const parsed = errorEnvelope.safeParse(body)
    throw new CrmApiError(parsed.success ? parsed.data.error.message : 'No se pudo completar la acción')
  }
  const parsed = dataEnvelope.safeParse(body)
  if (!parsed.success) throw new CrmApiError('Respuesta inesperada del servidor')
  return parsed.data.data as T
}

export async function apiGet<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' })
  return parseResponse<T>(response)
}

export async function apiSend<T>(url: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return parseResponse<T>(response)
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado'
}
