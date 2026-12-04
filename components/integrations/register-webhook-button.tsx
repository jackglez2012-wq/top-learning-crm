'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Webhook } from 'lucide-react'
import { Button, Modal } from '@/components/ui'
import { cn } from '@/lib/utils'

export interface RegisterWebhookButtonProps {
  integrationId: string
  /** true cuando el bot token está guardado o disponible en el entorno. */
  credentialsReady?: boolean
  className?: string
  variant?: 'primary' | 'secondary'
}

/** Registra el webhook de Telegram con confirmación explícita y irreversible. */
export function RegisterWebhookButton({
  integrationId,
  credentialsReady = true,
  className,
  variant = 'secondary',
}: RegisterWebhookButtonProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)

  async function register() {
    setBusy(true)
    setResult(null)
    try {
      const response = await fetch(`/api/channels/${integrationId}/register-webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      })
      const body = (await response.json()) as {
        data?: { detail?: string }
        error?: { code?: string; message?: string }
      }
      if (!response.ok) {
        setResult({
          ok: false,
          message: body.error?.message ?? 'No se pudo registrar el webhook',
        })
        return
      }
      setResult({
        ok: true,
        message: body.data?.detail ?? 'Webhook registrado y verificado con Telegram.',
      })
      router.refresh()
    } catch {
      setResult({ ok: false, message: 'No se pudo contactar con el servidor' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button
        variant={variant}
        size="sm"
        className={cn(className)}
        onClick={() => {
          setResult(null)
          setOpen(true)
        }}
        disabled={!credentialsReady || busy}
        title={credentialsReady ? undefined : 'Guarda primero el bot token y el secreto del webhook'}
      >
        <Webhook className="h-4 w-4" />
        Registrar webhook
      </Button>

      <Modal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false)
        }}
        title="Registrar webhook de Telegram"
      >
        <div className="space-y-4 text-sm text-ink-soft">
          <p>
            Se llamará a <code className="rounded bg-neutral-100 px-1 py-0.5 text-xs">setWebhook</code>{' '}
            con la URL del CRM y el secreto configurado. Esto <strong>sobrescribe</strong> el webhook
            actual del bot.
          </p>
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            No configures el mismo bot con el Telegram Trigger de n8n simultáneamente: elige un único
            destino de updates. El CRM reenvía los eventos a n8n.
          </p>
          {result && (
            <p className={cn('text-xs', result.ok ? 'text-green-700' : 'text-cherry')}>
              {result.message}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setOpen(false)}
              disabled={busy}
            >
              Cancelar
            </Button>
            <Button variant="primary" size="sm" onClick={register} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Webhook className="h-4 w-4" />}
              Sí, registrar webhook
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
