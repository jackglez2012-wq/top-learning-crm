'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { AlertCircle, Building2, Lock, Mail, User } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Button, Input } from '@/components/ui'

type Mode = 'login' | 'register'

function Field({
  label,
  htmlFor,
  icon: Icon,
  children,
}: {
  label: string
  htmlFor: string
  icon: LucideIcon
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-ink-soft">
        {label}
      </label>
      <div className="relative">
        <Icon
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
        />
        {children}
      </div>
    </div>
  )
}

function readErrorMessage(value: unknown): string {
  if (typeof value === 'object' && value !== null && 'error' in value) {
    const error = (value as { error?: unknown }).error
    if (typeof error === 'object' && error !== null && 'message' in error) {
      const message = (error as { message?: unknown }).message
      if (typeof message === 'string') return message
    }
  }
  return 'No se pudo completar la operación. Intenta de nuevo.'
}

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [workspaceName, setWorkspaceName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const isRegister = mode === 'register'

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login'
      const payload = isRegister
        ? { name, email, password, workspaceName }
        : { email, password }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null)
        setError(readErrorMessage(body))
        return
      }

      window.location.href = '/inbox'
    } catch {
      setError('No se pudo conectar con el servidor. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-100 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white">
          <div className="border-b border-neutral-200 px-6 py-6 text-center">
            <div className="mb-4 flex items-center justify-center gap-2">
              <span className="text-xl font-semibold tracking-tight text-ink">Conversa</span>
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-semibold tracking-tight text-ink">
              {isRegister ? 'Crea tu espacio de trabajo' : 'Bienvenido de nuevo'}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              {isRegister
                ? 'Configura tu cuenta para empezar a conversar.'
                : 'Inicia sesión para acceder a tu bandeja.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 px-6 py-6">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {isRegister && (
              <Field label="Nombre completo" htmlFor="name" icon={User}>
                <Input
                  id="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Tu nombre"
                  className="h-11 pl-10"
                />
              </Field>
            )}

            <Field label="Correo electrónico" htmlFor="email" icon={Mail}>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nombre@empresa.com"
                className="h-11 pl-10"
              />
            </Field>

            <Field label="Contraseña" htmlFor="password" icon={Lock}>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={isRegister ? 'Mínimo 8 caracteres' : 'Tu contraseña'}
                className="h-11 pl-10"
              />
            </Field>

            {isRegister && (
              <Field label="Nombre del espacio de trabajo" htmlFor="workspaceName" icon={Building2}>
                <Input
                  id="workspaceName"
                  name="workspaceName"
                  type="text"
                  required
                  value={workspaceName}
                  onChange={(event) => setWorkspaceName(event.target.value)}
                  placeholder="Mi empresa"
                  className="h-11 pl-10"
                />
              </Field>
            )}

            <Button type="submit" disabled={loading} className="h-11 w-full">
              {loading
                ? 'Un momento…'
                : isRegister
                  ? 'Crear cuenta'
                  : 'Iniciar sesión'}
            </Button>
          </form>

          <div className="border-t border-neutral-200 px-6 py-4 text-center text-sm text-ink-muted">
            {isRegister ? '¿Ya tienes una cuenta? ' : '¿Aún no tienes cuenta? '}
            <button
              type="button"
              onClick={() => switchMode(isRegister ? 'login' : 'register')}
              className="font-medium text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {isRegister ? 'Inicia sesión' : 'Crear cuenta'}
            </button>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-ink-muted">
          Conversa CRM · Un solo inbox para todos tus canales
        </p>
      </div>
    </div>
  )
}
