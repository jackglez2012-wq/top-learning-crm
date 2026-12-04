import Link from 'next/link'
import { ArrowLeft, BookOpen } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, PageHeader } from '@/components/ui'
import { WebhookCopy } from '@/components/integrations/webhook-copy'
import { requireAdmin } from '@/lib/auth'
import { getAppUrl } from '@/services/integrations'

export const dynamic = 'force-dynamic'

const codeClass = 'rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs text-ink'

/** Documentación mínima de la API dentro del centro de integraciones. */
export default async function ApiDocsPage() {
  const session = await requireAdmin()
  void session
  const appUrl = getAppUrl()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documentación de la API"
        description="Contrato de eventos, autenticación y respuesta de n8n para el CRM conversacional."
        actions={
          <Link
            href="/integrations"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink-soft hover:bg-bone"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a integraciones
          </Link>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Base URL y autenticación</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-ink-soft">
          <WebhookCopy url={`${appUrl}/api`} />
          <p>
            Las rutas de escritura usan <code className={codeClass}>Authorization: Bearer cw_live_…</code>.
            Crea claves en{' '}
            <Link href="/settings/api-keys" className="text-accent hover:underline">
              /settings/api-keys
            </Link>
            . El token se muestra una sola vez; en la base solo se guarda su hash. Los scopes son{' '}
            <code className={codeClass}>read</code>, <code className={codeClass}>write</code> y{' '}
            <code className={codeClass}>webhook</code>.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle id="webhooks">Webhooks salientes hacia n8n</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-ink-soft">
          <p>
            Por cada mensaje entrante en una conversación{' '}
            <code className={codeClass}>AUTOMATIC</code> se entrega un{' '}
            <code className={codeClass}>message.created</code>. En modo{' '}
            <code className={codeClass}>HUMAN</code> el mensaje se guarda, pero no se entrega.
          </p>
          <pre className="overflow-x-auto rounded-lg border border-line bg-bone p-3 text-xs leading-relaxed text-ink">
{`{
  "event": "message.created",
  "event_id": "<WebhookDelivery.eventId>",
  "workspace_id": "<workspaceId>",
  "contact_id": "<contactId>",
  "conversation_id": "<conversationId>",
  "message_id": "<messageId>",
  "channel": "TELEGRAM",
  "direction": "INBOUND",
  "automation_mode": "AUTOMATIC",
  "content": "Hola, quisiera una cotización",
  "created_at": "2026-12-03T21:00:00.000Z"
}`}
          </pre>
          <p>
            Cabeceras: <code className={codeClass}>X-Conversa-Event</code>,{' '}
            <code className={codeClass}>X-Conversa-Delivery</code> y{' '}
            <code className={codeClass}>X-Conversa-Signature: sha256=&lt;HMAC del raw body con N8N_WEBHOOK_SECRET&gt;</code>.
          </p>
          <p>
            El workflow importable <code className={codeClass}>n8n-crm-integration.json</code> filtra por{' '}
            <code className={codeClass}>automation_mode === 'AUTOMATIC'</code> y responde con la API.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Respuesta de n8n</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-ink-soft">
          <WebhookCopy url={`${appUrl}/api/n8n/respond`} />
          <pre className="overflow-x-auto rounded-lg border border-line bg-bone p-3 text-xs leading-relaxed text-ink">
{`POST /api/n8n/respond
Authorization: Bearer <cw_live_...>   # scope webhook
X-Conversa-Signature: sha256=<HMAC del raw body con N8N_WEBHOOK_SECRET>

{
  "event_id": "<mismo event_id recibido>",
  "conversation_id": "<id>",
  "text": "Hola, hemos recibido tu mensaje...",
  "internal": false
}`}
          </pre>
          <p>
            El servidor valida firma, API key, idempotencia del delivery, pertenencia de la conversación
            y modo. Responde <code className={codeClass}>409</code> si el evento ya se procesó,{' '}
            <code className={codeClass}>423</code> si la conversación está en modo humano y{' '}
            <code className={codeClass}>404</code> si no existe. Los bots nunca pueden crear notas
            internas: <code className={codeClass}>internal: true</code> se rechaza.
          </p>
          <p>
            Configura las reglas de automatización en{' '}
            <Link href="/automations" className="text-accent hover:underline">
              /automations
            </Link>
            .
          </p>
        </CardContent>
      </Card>

      <p className="flex items-center gap-2 text-xs text-ink-muted">
        <BookOpen className="h-3.5 w-3.5" />
        Los secretos (bot token, claves API y N8N_WEBHOOK_SECRET) nunca se muestran en esta pantalla.
      </p>
    </div>
  )
}
