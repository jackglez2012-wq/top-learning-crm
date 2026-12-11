import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { AiAssistant } from '@/components/ai/ai-assistant'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui'

const FUNCTIONS = [
  {
    title: 'Sugerir respuesta',
    detail: 'En la bandeja, botón «Sugerir respuesta» en el editor: la IA redacta y tú la revisas antes de enviar.',
    href: '/inbox',
    cta: 'Ir a la bandeja',
  },
  {
    title: 'Resumir conversación',
    detail: 'En la conversación abierta, botón «Resumir con IA»: resumen en viñetas del hilo completo.',
    href: '/inbox',
    cta: 'Ver conversaciones',
  },
  {
    title: 'Mejorar texto',
    detail: 'Botón «Mejorar texto» junto al editor: corrige ortografía y tono sin enviar nada solo.',
    href: '/inbox',
    cta: 'Probar en el inbox',
  },
  {
    title: 'Chatbot interno',
    detail: 'Este asistente responde con datos de tu espacio (contactos, conversaciones, pipeline) y el centro de ayuda.',
    href: '/settings/ai',
    cta: 'Configurar IA',
  },
]

export default async function AssistantPage() {
  await requireUser()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Chatbot IA</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Asistente interno estilo Chatwoot Captain, con modelos gratuitos de OpenRouter. Pregunta, resume y redacta sin salir del CRM.
        </p>
      </div>

      <AiAssistant />

      <div className="grid gap-4 md:grid-cols-2">
        {FUNCTIONS.map((item) => (
          <Card key={item.title}>
            <CardHeader>
              <CardTitle>{item.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-ink-soft">{item.detail}</p>
              <Link href={item.href} className="text-sm font-medium text-accent hover:underline">
                {item.cta} →
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
