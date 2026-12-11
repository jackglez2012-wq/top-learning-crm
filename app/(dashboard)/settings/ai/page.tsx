import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { AI_PROVIDERS } from '@/lib/constants'
import { safeJson } from '@/lib/utils'
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Select } from '@/components/ui'
import { KnowledgeSearch } from '@/components/ai/knowledge-search'
import { AiAssistant } from '@/components/ai/ai-assistant'

const aiSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(AI_PROVIDERS),
  model: z.string().trim().min(1).max(100),
  features: z.object({
    suggestions: z.boolean(),
    summary: z.boolean(),
    classification: z.boolean(),
    rag: z.boolean(),
  }),
})

async function saveAiSettings(formData: FormData) {
  'use server'
  const session = await requireAdmin()
  const parsed = aiSchema.safeParse({
    enabled: formData.get('enabled') === 'on',
    provider: formData.get('provider'),
    model: formData.get('model'),
    features: {
      suggestions: formData.get('suggestions') === 'on',
      summary: formData.get('summary') === 'on',
      classification: formData.get('classification') === 'on',
      rag: formData.get('rag') === 'on',
    },
  })
  if (!parsed.success) redirect('/settings/ai?error=validacion')

  await prisma.aiSetting.upsert({
    where: { workspaceId: session.workspaceId },
    update: parsed.data,
    create: { workspaceId: session.workspaceId, ...parsed.data },
  })
  await prisma.auditLog.create({
    data: {
      workspaceId: session.workspaceId,
      actorId: session.userId,
      action: 'ai.settings.updated',
      targetType: 'AiSetting',
      targetId: session.workspaceId,
      metadata: { enabled: parsed.data.enabled, provider: parsed.data.provider },
    },
  })
  revalidatePath('/settings/ai')
  redirect('/settings/ai?saved=1')
}

const FEATURES: Array<{ key: 'suggestions' | 'summary' | 'classification' | 'rag'; label: string; detail: string }> = [
  { key: 'suggestions', label: 'Sugerencias de respuesta', detail: 'Propone respuestas en las conversaciones.' },
  { key: 'summary', label: 'Resúmenes', detail: 'Genera resúmenes automáticos.' },
  { key: 'classification', label: 'Clasificación', detail: 'Intención, idioma y sentimiento.' },
  { key: 'rag', label: 'Búsqueda en el help center', detail: 'Usa artículos publicados como contexto.' },
]

export default async function AiSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const session = await requireAdmin()
  const params = await searchParams
  const setting = await prisma.aiSetting.findUnique({ where: { workspaceId: session.workspaceId } })
  const features = safeJson<Record<string, boolean>>(setting?.features ?? {}, {})

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Inteligencia artificial</h1>
        <p className="mt-1 text-sm text-ink-muted">Módulo opcional. Sin IA el producto sigue funcionando con sugerencias locales deterministas.</p>
      </div>

      {params.saved && <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">Configuración guardada.</p>}
      {params.error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">Revisa los datos del formulario.</p>}

      <Card>
        <CardHeader><CardTitle>Proveedor</CardTitle></CardHeader>
        <CardContent>
          <form action={saveAiSettings} className="max-w-xl space-y-4">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" name="enabled" defaultChecked={setting?.enabled ?? false} className="h-4 w-4 accent-accent" />
              Activar módulo de IA
            </label>
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Proveedor
              <Select name="provider" defaultValue={setting?.provider ?? 'openrouter'}>
                {AI_PROVIDERS.map((provider) => (
                  <option key={provider} value={provider}>{provider}</option>
                ))}
              </Select>
            </label>
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Modelo
              <Input name="model" defaultValue={setting?.model ?? 'meta/muse-ember-1.1:free'} required />
              <span className="mt-1 block text-[11px] text-ink-muted">En OpenRouter se usan solo modelos gratuitos (:free).</span>
            </label>

            <fieldset className="space-y-2">
              <legend className="text-xs font-medium uppercase tracking-wide text-ink-muted">Funciones</legend>
              {FEATURES.map((feature) => (
                <label key={feature.key} className="flex items-start gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    name={feature.key}
                    defaultChecked={features[feature.key] === true}
                    className="mt-1 h-4 w-4 accent-accent"
                  />
                  <span>
                    {feature.label}
                    <span className="block text-xs text-ink-muted">{feature.detail}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <Button type="submit">Guardar configuración</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Estado del entorno</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div><dt className="text-xs uppercase text-ink-muted">AI_ENABLED</dt><dd className="text-ink">{process.env.AI_ENABLED === 'true' ? 'Activado' : 'Desactivado'}</dd></div>
            <div><dt className="text-xs uppercase text-ink-muted">OPENROUTER_API_KEY</dt><dd className="text-ink">{process.env.OPENROUTER_API_KEY ? 'Configurada' : 'No configurada'}</dd></div>
            <div><dt className="text-xs uppercase text-ink-muted">AI_MODEL</dt><dd className="break-all text-ink">{process.env.OPENROUTER_MODEL || process.env.AI_MODEL || 'meta/muse-ember-1.1:free'}</dd></div>
            <div><dt className="text-xs uppercase text-ink-muted">OPENAI_API_KEY</dt><dd className="text-ink">{process.env.OPENAI_API_KEY ? 'Configurada' : 'No configurada'}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-ink-muted">
            Si la IA está desactivada o faltan credenciales, se usa el proveedor local (sin llamadas de red).
          </p>
        </CardContent>
      </Card>

      <AiAssistant />

      <KnowledgeSearch />
    </div>
  )
}
