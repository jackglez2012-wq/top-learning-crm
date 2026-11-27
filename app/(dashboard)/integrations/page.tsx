import { PageHeader } from '@/components/ui'
import { ChannelCard } from '@/components/integrations/channel-card'
import { requireAdmin } from '@/lib/auth'
import { CHANNELS } from '@/lib/constants'
import { listIntegrations } from '@/services/integrations'

export const dynamic = 'force-dynamic'

/** Tarjetas de los 8 canales con estado real, última sincronización y webhook. */
export default async function IntegrationsPage() {
  const session = await requireAdmin()
  const integrations = await listIntegrations(session.workspaceId)
  const byChannel = new Map(integrations.map((item) => [item.channel, item]))

  return (
    <div>
      <PageHeader
        title="Integraciones"
        description="Conecta tus canales y centraliza todas las conversaciones en una sola bandeja."
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {CHANNELS.map((channel) => (
          <ChannelCard
            key={channel.id}
            channel={channel}
            integration={byChannel.get(channel.id) ?? null}
          />
        ))}
      </div>
    </div>
  )
}
