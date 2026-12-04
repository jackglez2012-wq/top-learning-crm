import Link from 'next/link'
import { ArrowRight, BookOpen, KeyRound, Webhook, Workflow } from 'lucide-react'
import { PageHeader } from '@/components/ui'
import { ChannelCard } from '@/components/integrations/channel-card'
import { ResourceCard } from '@/components/integrations/resource-card'
import { WebhookCopy } from '@/components/integrations/webhook-copy'
import { requireAdmin } from '@/lib/auth'
import { CHANNELS, CHANNEL_MAP } from '@/lib/constants'
import { getAppUrl, listIntegrations } from '@/services/integrations'
import { effectiveStatus } from '@/components/integrations/status-badge'

export const dynamic = 'force-dynamic'

const linkClass =
  'inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline'

/** Centro de integraciones: Telegram, n8n, API REST y Webhooks primero. */
export default async function IntegrationsPage() {
  const session = await requireAdmin()
  const integrations = await listIntegrations(session.workspaceId)
  const byChannel = new Map(integrations.map((item) => [item.channel, item]))
  const telegram = byChannel.get('TELEGRAM') ?? null
  const appUrl = getAppUrl()

  return (
    <div className="space-y-8">
      <PageHeader
        title="Integraciones"
        description="Conecta tus canales, automatiza respuestas con n8n y expón tu CRM vía API."
        actions={
          <Link href="/integrations/api-docs" className={linkClass}>
            <BookOpen className="h-4 w-4" />
            Documentación de la API
          </Link>
        }
      />

      <section aria-labelledby="featured-integrations" className="space-y-3">
        <div>
          <h2 id="featured-integrations" className="text-sm font-semibold text-ink">
            Integraciones principales
          </h2>
          <p className="text-xs text-ink-muted">
            Telegram, n8n, API REST y Webhooks: empieza aquí.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <ChannelCard channel={CHANNEL_MAP.TELEGRAM} integration={telegram} />

          <ResourceCard
            icon={Workflow}
            title="n8n"
            tagline="Automatizaciones"
            description="El CRM envía message.created a n8n y n8n responde mediante la API. Importa el workflow incluido en el proyecto."
            badge="Sincronización"
          >
            <p className="text-xs text-ink-muted">
              Importa <code className="rounded bg-neutral-100 px-1 py-0.5">n8n-crm-integration.json</code>.{' '}
              Define <code className="rounded bg-neutral-100 px-1 py-0.5">CRM_URL</code>,{' '}
              <code className="rounded bg-neutral-100 px-1 py-0.5">CRM_API_KEY</code> (scope{' '}
              <code className="rounded bg-neutral-100 px-1 py-0.5">webhook</code>) y{' '}
              <code className="rounded bg-neutral-100 px-1 py-0.5">N8N_WEBHOOK_SECRET</code>. No uses el
              Telegram Trigger con el mismo bot a la vez.
            </p>
            <WebhookCopy url={`${appUrl}/api/n8n/respond`} />
            <div className="flex flex-wrap gap-4">
              <Link href="/automations" className={linkClass}>
                Automatizaciones <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href="/settings/api-keys" className={linkClass}>
                Claves API <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </ResourceCard>

          <ResourceCard
            icon={KeyRound}
            title="API REST"
            tagline="cw_live_… · scopes read/write/webhook"
            description="Crea una clave con un solo uso visible, consulta conversaciones y publica respuestas. Las claves se guardan hasheadas."
            badge="Disponible"
          >
            <WebhookCopy url={`${appUrl}/api`} />
            <div className="flex flex-wrap gap-4">
              <Link href="/settings/api-keys" className={linkClass}>
                Gestionar claves <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href="/integrations/api-docs" className={linkClass}>
                Ver documentación <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </ResourceCard>

          <ResourceCard
            icon={Webhook}
            title="Webhooks"
            tagline="Eventos firmados HMAC-SHA256"
            description="Suscríbete a message.created, message.updated y conversation.updated. Cada entrega se firma con X-Conversa-Signature y se reintenta de forma durable."
            badge="Disponible"
          >
            {telegram ? (
              <WebhookCopy url={telegram.webhookUrl} />
            ) : (
              <p className="text-xs text-ink-muted">
                La URL de Telegram aparece al crear la integración.
              </p>
            )}
            <Link href="/integrations/api-docs#webhooks" className={linkClass}>
              Contrato de eventos <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </ResourceCard>
        </div>
      </section>

      <section aria-labelledby="other-channels" className="space-y-3">
        <div>
          <h2 id="other-channels" className="text-sm font-semibold text-ink">
            Otros canales
          </h2>
          <p className="text-xs text-ink-muted">
            Se habilitan cuando su conexión esté verificada de extremo a extremo.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {CHANNELS.filter((channel) => channel.id !== 'TELEGRAM').map((channel) => {
            const integration = byChannel.get(channel.id) ?? null
            return (
              <ChannelCard
                key={channel.id}
                channel={channel}
                integration={integration}
                comingSoon={effectiveStatus(integration) !== 'CONNECTED'}
              />
            )
          })}
        </div>
      </section>

      <section className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-line bg-bone px-5 py-4">
        <span className="text-xs font-medium text-ink-soft">Atajos</span>
        <Link href="/automations" className={linkClass}>
          Automatizaciones
        </Link>
        <Link href="/settings/api-keys" className={linkClass}>
          Claves API
        </Link>
        <Link href="/integrations/api-docs" className={linkClass}>
          Documentación de la API
        </Link>
      </section>
    </div>
  )
}
