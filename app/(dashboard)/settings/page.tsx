import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Select } from '@/components/ui'
import { formatDate } from '@/lib/utils'

const workspaceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  timezone: z.string().trim().min(2).max(80),
  locale: z.enum(['es', 'en', 'pt']),
})

const TIMEZONES = [
  'America/Mexico_City',
  'America/Bogota',
  'America/Argentina/Buenos_Aires',
  'America/New_York',
  'Europe/Madrid',
  'UTC',
]

async function updateWorkspace(formData: FormData) {
  'use server'
  const session = await requireAdmin()
  const parsed = workspaceSchema.safeParse({
    name: formData.get('name'),
    timezone: formData.get('timezone'),
    locale: formData.get('locale'),
  })
  if (!parsed.success) redirect('/settings?error=validacion')

  await prisma.workspace.update({ where: { id: session.workspaceId }, data: parsed.data })
  await prisma.auditLog.create({
    data: {
      workspaceId: session.workspaceId,
      actorId: session.userId,
      action: 'workspace.updated',
      targetType: 'Workspace',
      targetId: session.workspaceId,
      metadata: {},
    },
  })
  revalidatePath('/settings')
  redirect('/settings?saved=1')
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const session = await requireAdmin()
  const params = await searchParams
  const workspace = await prisma.workspace.findUnique({ where: { id: session.workspaceId } })
  if (!workspace) notFound()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Ajustes</h1>
        <p className="mt-1 text-sm text-ink-muted">Datos generales del workspace.</p>
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <a href="/settings/members" className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-ink hover:border-accent hover:text-accent">Miembros</a>
        <a href="/settings/ai" className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-ink hover:border-accent hover:text-accent">Inteligencia artificial</a>
      </div>

      {params.saved && <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">Cambios guardados.</p>}
      {params.error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">Revisa los datos del formulario.</p>}

      <Card>
        <CardHeader><CardTitle>Workspace</CardTitle></CardHeader>
        <CardContent>
          <form action={updateWorkspace} className="max-w-xl space-y-4">
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Nombre
              <Input name="name" defaultValue={workspace.name} required />
            </label>
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Zona horaria
              <Select name="timezone" defaultValue={workspace.timezone}>
                {TIMEZONES.includes(workspace.timezone) ? null : <option value={workspace.timezone}>{workspace.timezone}</option>}
                {TIMEZONES.map((zone) => (
                  <option key={zone} value={zone}>{zone}</option>
                ))}
              </Select>
            </label>
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Idioma
              <Select name="locale" defaultValue={workspace.locale}>
                <option value="es">Español</option>
                <option value="en">English</option>
                <option value="pt">Português</option>
              </Select>
            </label>
            <Button type="submit">Guardar cambios</Button>
          </form>
          <p className="mt-4 text-xs text-ink-muted">Creado el {formatDate(workspace.createdAt)} · Identificador: {workspace.slug}</p>
        </CardContent>
      </Card>
    </div>
  )
}
