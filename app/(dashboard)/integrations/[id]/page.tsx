import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { PageHeader } from '@/components/ui'
import { SetupForm } from '@/components/integrations/setup-form'
import { requireAdmin } from '@/lib/auth'
import { CHANNEL_MAP } from '@/lib/constants'
import { getIntegration, getSetupForIntegration } from '@/services/integrations'

export const dynamic = 'force-dynamic'

/** Configuración de una integración: credenciales, instrucciones y prueba. */
export default async function IntegrationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requireAdmin()
  const { id } = await params

  const integration = await getIntegration(session.workspaceId, id).catch(() => null)
  const setup = await getSetupForIntegration(session.workspaceId, id).catch(() => null)
  if (!integration || !setup) notFound()

  const channelDef = CHANNEL_MAP[integration.channel]

  return (
    <div>
      <PageHeader
        title={integration.name}
        description={channelDef?.description ?? 'Configura este canal.'}
        actions={
          <Link
            href="/integrations"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 text-sm font-medium text-ink-soft hover:bg-neutral-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a integraciones
          </Link>
        }
      />
      <SetupForm
        integration={integration}
        fields={channelDef?.fields ?? []}
        setup={setup}
      />
    </div>
  )
}
