/** Cliente mínimo para el contrato de respuesta { data } / { error } de la API. */

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json')

  const response = await fetch(url, { ...init, headers })
  const json: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = json as { error?: { message?: string } } | null
    throw new Error(error?.error?.message ?? 'No se pudo completar la solicitud')
  }
  const payload = json as { data: T } | null
  if (!payload || !('data' in payload)) {
    throw new Error('Respuesta inesperada del servidor')
  }
  return payload.data
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado'
}
