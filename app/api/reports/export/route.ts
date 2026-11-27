import { z } from 'zod'
import { withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/db'

const querySchema = z.object({
  type: z.enum(['conversations', 'deals']),
})

function cell(value: string | number | null | undefined): string {
  const text = value == null ? '' : String(value)
  return `"${text.replace(/"/g, '""')}"`
}

function csv(header: string[], rows: Array<Array<string | number | null | undefined>>): string {
  return [header.join(','), ...rows.map((row) => row.map(cell).join(','))].join('\r\n')
}

export const GET = withErrors(async (request: Request) => {
  const session = await requireAdmin()
  const { type } = querySchema.parse({ type: new URL(request.url).searchParams.get('type') })

  let content: string
  let filename: string

  if (type === 'conversations') {
    const rows = await prisma.conversation.findMany({
      where: { workspaceId: session.workspaceId },
      select: {
        id: true,
        createdAt: true,
        status: true,
        subject: true,
        integration: { select: { channel: true } },
        contact: { select: { name: true } },
        assignee: { select: { name: true } },
        _count: { select: { messages: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 10000,
    })
    content = csv(
      ['ID', 'Fecha', 'Canal', 'Contacto', 'Estado', 'Asunto', 'Agente', 'Mensajes'],
      rows.map((row) => [
        row.id,
        row.createdAt.toISOString(),
        row.integration.channel,
        row.contact.name,
        row.status,
        row.subject,
        row.assignee?.name,
        row._count.messages,
      ]),
    )
    filename = 'conversaciones'
  } else {
    const rows = await prisma.deal.findMany({
      where: { workspaceId: session.workspaceId },
      select: {
        id: true,
        title: true,
        status: true,
        amountCents: true,
        currency: true,
        createdAt: true,
        stage: { select: { name: true } },
        contact: { select: { name: true } },
        company: { select: { name: true } },
        owner: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 10000,
    })
    content = csv(
      ['ID', 'Título', 'Etapa', 'Estado', 'Monto (centavos)', 'Moneda', 'Contacto', 'Empresa', 'Responsable', 'Creado'],
      rows.map((row) => [
        row.id,
        row.title,
        row.stage.name,
        row.status,
        row.amountCents,
        row.currency,
        row.contact?.name,
        row.company?.name,
        row.owner?.name,
        row.createdAt.toISOString(),
      ]),
    )
    filename = 'negocios'
  }

  // BOM para que Excel respete UTF-8 en caracteres españoles.
  return new Response(`\uFEFF${content}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="conversa-${filename}-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
})
