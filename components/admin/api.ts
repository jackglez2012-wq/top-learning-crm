/** Cliente mínimo para las rutas admin: desenvuelve `{ data }` y convierte `{ error }` en Error. */
export async function adminFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const hasBody = typeof init?.body === 'string'
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  })

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new Error('El servidor devolvió una respuesta no válida')
  }

  if (!response.ok) {
    const failure = payload as { error?: { message?: string } }
    throw new Error(failure?.error?.message ?? `Error ${response.status}`)
  }

  const wrapped = payload as { data?: T }
  if (wrapped && typeof wrapped === 'object' && 'data' in wrapped) return wrapped.data as T
  return payload as T
}
