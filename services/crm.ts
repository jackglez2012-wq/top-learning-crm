/**
 * CRM: lógica de negocio reutilizable (contactos, empresas, pipelines, negocios,
 * tareas, etiquetas y actividades). Toda consulta se filtra por workspaceId.
 */
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { HttpError } from '@/lib/api'
import { DEAL_STATUSES, PRIORITIES, TASK_STATUSES } from '@/lib/constants'
import { prisma } from '@/lib/db'

export const ACTIVITY_TYPES = ['NOTE', 'CALL', 'EMAIL', 'MEETING', 'STATUS_CHANGE'] as const
export const DEFAULT_STAGES = [
  'Nuevo lead',
  'Contactado',
  'Interesado',
  'Cotización enviada',
  'Negociación',
  'Cliente ganado',
  'Cliente perdido',
] as const

/** Alias de las etapas del pipeline anterior, para no perder negocios al normalizar. */
const LEGACY_STAGE_ALIASES: Record<string, string> = {
  Nuevo: 'Nuevo lead',
  'En contacto': 'Contactado',
  Propuesta: 'Cotización enviada',
  Ganado: 'Cliente ganado',
  Perdido: 'Cliente perdido',
}

// ---------------------------------------------------------------------------
// Esquemas Zod (entrada de las rutas API)
// ---------------------------------------------------------------------------

const optionalText = z.string().trim().max(4000).nullish()
const optionalId = z.string().min(1).nullish()
const optionalDate = z.coerce.date().nullish()
const jsonObject = z
  .record(z.unknown())
  .refine((value) => !Array.isArray(value), 'Los atributos deben ser un objeto JSON')

export const contactCreateSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(160),
  email: z.string().trim().email('Correo electrónico no válido').max(200).nullish(),
  phone: z.string().trim().max(40).nullish(),
  companyId: optionalId,
  notes: optionalText,
  customAttributes: jsonObject.nullish(),
  tagIds: z.array(z.string().min(1)).optional(),
})

export const contactUpdateSchema = contactCreateSchema.partial()

export const companyCreateSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(160),
  domain: z.string().trim().max(200).nullish(),
  email: z.string().trim().email('Correo electrónico no válido').max(200).nullish(),
  phone: z.string().trim().max(40).nullish(),
  address: z.string().trim().max(300).nullish(),
  notes: optionalText,
})

export const companyUpdateSchema = companyCreateSchema.partial()

export const pipelineCreateSchema = z.object({
  name: z.string().trim().min(1).max(100).default('Ventas'),
  stages: z.array(z.string().trim().min(1).max(80)).min(1).optional(),
})

export const dealCreateSchema = z.object({
  title: z.string().trim().min(1, 'El título es obligatorio').max(200),
  description: optionalText,
  stageId: optionalId,
  contactId: optionalId,
  companyId: optionalId,
  ownerId: optionalId,
  amountCents: z.number().int().nonnegative().nullish(),
  currency: z.string().trim().min(3).max(10).default('MXN'),
  status: z.enum(DEAL_STATUSES).default('OPEN'),
  expectedCloseAt: optionalDate,
})

export const dealUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: optionalText,
  stageId: optionalId,
  contactId: optionalId,
  companyId: optionalId,
  ownerId: optionalId,
  amountCents: z.number().int().nonnegative().nullish(),
  currency: z.string().trim().min(3).max(10).optional(),
  status: z.enum(DEAL_STATUSES).optional(),
  expectedCloseAt: optionalDate,
})

export const taskCreateSchema = z.object({
  title: z.string().trim().min(1, 'El título es obligatorio').max(200),
  description: optionalText,
  status: z.enum(TASK_STATUSES).default('TODO'),
  priority: z.enum(PRIORITIES).default('NORMAL'),
  dueAt: optionalDate,
  assigneeId: optionalId,
  contactId: optionalId,
  companyId: optionalId,
  dealId: optionalId,
  conversationId: optionalId,
})

export const taskUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: optionalText,
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  dueAt: optionalDate,
  assigneeId: optionalId,
  contactId: optionalId,
  companyId: optionalId,
  dealId: optionalId,
  conversationId: optionalId,
})

export const tagCreateSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(60),
  color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, 'Color no válido').default('#F97316'),
})

export const activityCreateSchema = z
  .object({
    type: z.enum(ACTIVITY_TYPES).default('NOTE'),
    subject: z.string().trim().max(200).nullish(),
    body: z.string().trim().min(1, 'La nota no puede estar vacía').max(8000),
    contactId: optionalId,
    companyId: optionalId,
    dealId: optionalId,
  })
  .refine((value) => Boolean(value.contactId || value.companyId || value.dealId), {
    message: 'Indica un contacto, una empresa o un negocio',
    path: ['contactId'],
  })

export type ContactCreateInput = z.infer<typeof contactCreateSchema>
export type ContactUpdateInput = z.infer<typeof contactUpdateSchema>
export type CompanyCreateInput = z.infer<typeof companyCreateSchema>
export type CompanyUpdateInput = z.infer<typeof companyUpdateSchema>
export type PipelineCreateInput = z.infer<typeof pipelineCreateSchema>
export type DealCreateInput = z.infer<typeof dealCreateSchema>
export type DealUpdateInput = z.infer<typeof dealUpdateSchema>
export type TaskCreateInput = z.infer<typeof taskCreateSchema>
export type TaskUpdateInput = z.infer<typeof taskUpdateSchema>
export type TagCreateInput = z.infer<typeof tagCreateSchema>
export type ActivityCreateInput = z.infer<typeof activityCreateSchema>

// ---------------------------------------------------------------------------
// Includes tipados
// ---------------------------------------------------------------------------

const contactListItemInclude = Prisma.validator<Prisma.ContactInclude>()({
  company: { select: { id: true, name: true } },
  tags: { include: { tag: true } },
})

const contactDetailInclude = Prisma.validator<Prisma.ContactInclude>()({
  company: { select: { id: true, name: true } },
  tags: { include: { tag: true } },
  identifiers: { orderBy: { createdAt: 'desc' } },
  conversations: {
    take: 20,
    orderBy: { lastMessageAt: 'desc' },
    include: {
      integration: { select: { id: true, channel: true, name: true } },
      assignee: { select: { id: true, name: true } },
    },
  },
  deals: {
    orderBy: { createdAt: 'desc' },
    include: {
      stage: { select: { id: true, name: true } },
      pipeline: { select: { id: true, name: true } },
    },
  },
  activities: {
    orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    include: { actor: { select: { id: true, name: true } } },
  },
})

const companyListItemInclude = Prisma.validator<Prisma.CompanyInclude>()({
  _count: { select: { contacts: true, deals: true } },
})

const companyDetailInclude = Prisma.validator<Prisma.CompanyInclude>()({
  contacts: { orderBy: { name: 'asc' }, include: { tags: { include: { tag: true } } } },
  deals: {
    orderBy: { createdAt: 'desc' },
    include: {
      stage: { select: { id: true, name: true } },
      pipeline: { select: { id: true, name: true } },
    },
  },
  activities: {
    orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    include: { actor: { select: { id: true, name: true } } },
  },
})

const dealInclude = Prisma.validator<Prisma.DealInclude>()({
  pipeline: { select: { id: true, name: true } },
  stage: { select: { id: true, name: true, position: true } },
  contact: { select: { id: true, name: true } },
  company: { select: { id: true, name: true } },
  owner: { select: { id: true, name: true } },
})

const taskInclude = Prisma.validator<Prisma.TaskInclude>()({
  assignee: { select: { id: true, name: true } },
  contact: { select: { id: true, name: true } },
  company: { select: { id: true, name: true } },
  deal: { select: { id: true, title: true } },
})

const activityInclude = Prisma.validator<Prisma.ActivityInclude>()({
  actor: { select: { id: true, name: true } },
  contact: { select: { id: true, name: true } },
  company: { select: { id: true, name: true } },
  deal: { select: { id: true, title: true } },
})

export type ContactListItem = Prisma.ContactGetPayload<{ include: typeof contactListItemInclude }>
export type ContactDetail = Prisma.ContactGetPayload<{ include: typeof contactDetailInclude }>
export type CompanyListItem = Prisma.CompanyGetPayload<{ include: typeof companyListItemInclude }>
export type CompanyDetail = Prisma.CompanyGetPayload<{ include: typeof companyDetailInclude }>
export type DealItem = Prisma.DealGetPayload<{ include: typeof dealInclude }>
export type TaskItem = Prisma.TaskGetPayload<{ include: typeof taskInclude }>
export type ActivityItem = Prisma.ActivityGetPayload<{ include: typeof activityInclude }>

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

function jsonValue(value: Record<string, unknown> | null | undefined): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue
}

function normalizeDuplicateValue(value: string | null | undefined, field: 'email' | 'phone'): string {
  if (!value) return ''
  const trimmed = value.trim()
  return field === 'phone'
    ? trimmed.replace(/\D/g, '')
    : trimmed.toLocaleLowerCase('es')
}

async function assertCompany(workspaceId: string, id: string | null | undefined) {
  if (!id) return
  const found = await prisma.company.findFirst({ where: { id, workspaceId }, select: { id: true } })
  if (!found) throw new HttpError(400, 'La empresa indicada no existe', 'INVALID_REFERENCE')
}

async function assertContact(workspaceId: string, id: string | null | undefined) {
  if (!id) return
  const found = await prisma.contact.findFirst({ where: { id, workspaceId }, select: { id: true } })
  if (!found) throw new HttpError(400, 'El contacto indicado no existe', 'INVALID_REFERENCE')
}

async function assertDeal(workspaceId: string, id: string | null | undefined) {
  if (!id) return
  const found = await prisma.deal.findFirst({ where: { id, workspaceId }, select: { id: true } })
  if (!found) throw new HttpError(400, 'El negocio indicado no existe', 'INVALID_REFERENCE')
}

async function assertUser(workspaceId: string, id: string | null | undefined) {
  if (!id) return
  const found = await prisma.user.findFirst({
    where: { id, isActive: true, memberships: { some: { workspaceId, isActive: true } } },
    select: { id: true },
  })
  if (!found) throw new HttpError(400, 'El usuario indicado no existe en este workspace', 'INVALID_REFERENCE')
}

async function assertTags(workspaceId: string, ids: string[]) {
  const unique = Array.from(new Set(ids))
  if (unique.length === 0) return
  const count = await prisma.tag.count({ where: { id: { in: unique }, workspaceId } })
  if (count !== unique.length) throw new HttpError(400, 'Alguna etiqueta no existe', 'INVALID_REFERENCE')
}

async function assertStage(workspaceId: string, id: string | null | undefined) {
  if (!id) return null
  const stage = await prisma.pipelineStage.findFirst({
    where: { id, pipeline: { workspaceId } },
    select: { id: true, pipelineId: true },
  })
  if (!stage) throw new HttpError(400, 'La etapa indicada no existe', 'INVALID_REFERENCE')
  return stage
}

// ---------------------------------------------------------------------------
// Contactos
// ---------------------------------------------------------------------------

export interface ContactFilters {
  search?: string
  tagId?: string
  /** Modo de búsqueda de posibles duplicados. Requiere `value`. */
  duplicate?: 'email' | 'phone'
  value?: string
  /** Contacto a excluir (por ejemplo, el que se está editando). */
  excludeId?: string
}

export type ContactWithDuplicate = ContactListItem & { possibleDuplicate: boolean }

export async function listContacts(
  workspaceId: string,
  filters: ContactFilters = {},
): Promise<ContactWithDuplicate[]> {
  const where: Prisma.ContactWhereInput = { workspaceId }
  const search = filters.search?.trim()
  if (search) {
    where.OR = [{ name: { contains: search } }, { email: { contains: search } }, { phone: { contains: search } }]
  }
  if (filters.tagId) where.tags = { some: { tagId: filters.tagId } }
  if (filters.duplicate && filters.excludeId) where.id = { not: filters.excludeId }

  const items = await prisma.contact.findMany({
    where,
    include: contactListItemInclude,
    orderBy: { createdAt: 'desc' },
  })

  if (!filters.duplicate || !filters.value?.trim()) {
    return items.map((item) => ({ ...item, possibleDuplicate: false }))
  }

  const target = normalizeDuplicateValue(filters.value, filters.duplicate)
  return items.map((item) => {
    const field = filters.duplicate ?? 'email'
    const candidate = field === 'email' ? item.email : item.phone
    const normalized = normalizeDuplicateValue(candidate, field)
    return {
      ...item,
      possibleDuplicate: normalized.length > 0 && normalized === target,
    }
  })
}

export async function getContact(workspaceId: string, id: string): Promise<ContactDetail | null> {
  return prisma.contact.findFirst({ where: { id, workspaceId }, include: contactDetailInclude })
}

export async function createContact(workspaceId: string, input: ContactCreateInput): Promise<ContactListItem> {
  await assertCompany(workspaceId, input.companyId)
  const tagIds = Array.from(new Set(input.tagIds ?? []))
  await assertTags(workspaceId, tagIds)
  return prisma.contact.create({
    data: {
      workspaceId,
      name: input.name.trim(),
      email: clean(input.email),
      phone: clean(input.phone),
      notes: clean(input.notes),
      customAttributes: jsonValue(input.customAttributes),
      companyId: input.companyId || null,
      ...(tagIds.length > 0
        ? { tags: { create: tagIds.map((tagId) => ({ tag: { connect: { id: tagId } } })) } }
        : {}),
    },
    include: contactListItemInclude,
  })
}

export async function updateContact(
  workspaceId: string,
  id: string,
  input: ContactUpdateInput,
): Promise<ContactListItem> {
  const existing = await prisma.contact.findFirst({ where: { id, workspaceId }, select: { id: true } })
  if (!existing) throw new HttpError(404, 'Contacto no encontrado', 'NOT_FOUND')

  if (input.companyId !== undefined) await assertCompany(workspaceId, input.companyId)
  const tagIds = input.tagIds === undefined ? undefined : Array.from(new Set(input.tagIds))
  if (tagIds) await assertTags(workspaceId, tagIds)

  const { tagIds: _ignored, companyId, name, email, phone, notes, customAttributes } = input
  return prisma.$transaction(async (tx) => {
    if (tagIds) await tx.contactTag.deleteMany({ where: { contactId: id } })
    if (tagIds && tagIds.length > 0) {
      await tx.contactTag.createMany({
        data: tagIds.map((tagId) => ({ contactId: id, tagId })),
      })
    }
    return tx.contact.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(email !== undefined ? { email: clean(email) } : {}),
        ...(phone !== undefined ? { phone: clean(phone) } : {}),
        ...(notes !== undefined ? { notes: clean(notes) } : {}),
        ...(customAttributes !== undefined
          ? { customAttributes: jsonValue(customAttributes) }
          : {}),
        ...(companyId !== undefined ? { companyId: companyId || null } : {}),
      },
      include: contactListItemInclude,
    })
  })
}

export async function deleteContact(workspaceId: string, id: string): Promise<void> {
  const result = await prisma.contact.deleteMany({ where: { id, workspaceId } })
  if (result.count === 0) throw new HttpError(404, 'Contacto no encontrado', 'NOT_FOUND')
}

// ---------------------------------------------------------------------------
// Empresas
// ---------------------------------------------------------------------------

export async function listCompanies(workspaceId: string): Promise<CompanyListItem[]> {
  return prisma.company.findMany({
    where: { workspaceId },
    include: companyListItemInclude,
    orderBy: { name: 'asc' },
  })
}

export async function getCompany(workspaceId: string, id: string): Promise<CompanyDetail | null> {
  return prisma.company.findFirst({ where: { id, workspaceId }, include: companyDetailInclude })
}

export async function createCompany(workspaceId: string, input: CompanyCreateInput): Promise<CompanyListItem> {
  return prisma.company.create({
    data: {
      workspaceId,
      name: input.name.trim(),
      domain: clean(input.domain),
      email: clean(input.email),
      phone: clean(input.phone),
      address: clean(input.address),
      notes: clean(input.notes),
    },
    include: companyListItemInclude,
  })
}

export async function updateCompany(
  workspaceId: string,
  id: string,
  input: CompanyUpdateInput,
): Promise<CompanyListItem> {
  const existing = await prisma.company.findFirst({ where: { id, workspaceId }, select: { id: true } })
  if (!existing) throw new HttpError(404, 'Empresa no encontrada', 'NOT_FOUND')
  const { name, domain, email, phone, address, notes } = input
  return prisma.company.update({
    where: { id },
    data: {
      ...(name !== undefined ? { name: name.trim() } : {}),
      ...(domain !== undefined ? { domain: clean(domain) } : {}),
      ...(email !== undefined ? { email: clean(email) } : {}),
      ...(phone !== undefined ? { phone: clean(phone) } : {}),
      ...(address !== undefined ? { address: clean(address) } : {}),
      ...(notes !== undefined ? { notes: clean(notes) } : {}),
    },
    include: companyListItemInclude,
  })
}

export async function deleteCompany(workspaceId: string, id: string): Promise<void> {
  const result = await prisma.company.deleteMany({ where: { id, workspaceId } })
  if (result.count === 0) throw new HttpError(404, 'Empresa no encontrada', 'NOT_FOUND')
}

// ---------------------------------------------------------------------------
// Pipelines
// ---------------------------------------------------------------------------

export async function getDefaultPipeline(workspaceId: string) {
  return prisma.pipeline.findFirst({
    where: { workspaceId },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    include: { stages: { orderBy: { position: 'asc' } } },
  })
}

export async function ensureDefaultPipeline(workspaceId: string) {
  const existing = await getDefaultPipeline(workspaceId)
  if (!existing) {
    return prisma.pipeline.create({
      data: {
        workspaceId,
        name: 'Ventas',
        isDefault: true,
        stages: { create: DEFAULT_STAGES.map((name, position) => ({ name, position })) },
      },
      include: { stages: { orderBy: { position: 'asc' } } },
    })
  }

  // Los pipelines creados antes de la Fase 2 tenían otras etapas. Los
  // normalizamos sin borrar negocios: las etapas antiguas se renombran (su id
  // se conserva), las que faltan se crean y se reordena el tablero.
  const current = [...existing.stages].sort((a, b) => a.position - b.position)
  const canonical = new Set<string>(DEFAULT_STAGES)
  const targets = new Map<string, string>()
  const used = new Set<string>()
  for (const stage of current) {
    const name = canonical.has(stage.name) ? stage.name : LEGACY_STAGE_ALIASES[stage.name]
    if (name && !used.has(name)) {
      used.add(name)
      targets.set(stage.id, name)
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const stage of current) {
      const target = targets.get(stage.id)
      if (target && target !== stage.name) {
        await tx.pipelineStage.update({ where: { id: stage.id }, data: { name: target } })
      }
    }

    let nextPosition = current.reduce((max, stage) => Math.max(max, stage.position), -1) + 1
    for (const name of DEFAULT_STAGES) {
      if (used.has(name)) continue
      await tx.pipelineStage.create({
        data: { pipelineId: existing.id, name, position: nextPosition++ },
      })
    }

    const fallback = await tx.pipelineStage.findFirst({
      where: { pipelineId: existing.id, name: DEFAULT_STAGES[0] },
      select: { id: true },
    })
    if (fallback) {
      const extras = await tx.pipelineStage.findMany({
        where: { pipelineId: existing.id, name: { notIn: [...DEFAULT_STAGES] } },
        select: { id: true },
      })
      for (const extra of extras) {
        // Ningún negocio se pierde: se reasigna a la primera etapa canónica.
        await tx.deal.updateMany({
          where: { stageId: extra.id },
          data: { stageId: fallback.id },
        })
        await tx.pipelineStage.delete({ where: { id: extra.id } })
      }
    }

    const all = await tx.pipelineStage.findMany({
      where: { pipelineId: existing.id },
      orderBy: { position: 'asc' },
    })
    const orderOf = (name: string) => {
      const index = DEFAULT_STAGES.indexOf(name as (typeof DEFAULT_STAGES)[number])
      return index === -1 ? DEFAULT_STAGES.length : index
    }
    const ordered = [...all].sort(
      (a, b) => orderOf(a.name) - orderOf(b.name) || a.position - b.position,
    )
    // Posiciones temporales para no violar @@unique([pipelineId, position]).
    for (const [index, stage] of ordered.entries()) {
      await tx.pipelineStage.update({
        where: { id: stage.id },
        data: { position: 1000 + index },
      })
    }
    for (const [index, stage] of ordered.entries()) {
      await tx.pipelineStage.update({ where: { id: stage.id }, data: { position: index } })
    }
  })

  return prisma.pipeline.findFirstOrThrow({
    where: { id: existing.id },
    include: { stages: { orderBy: { position: 'asc' } } },
  })
}

export async function createPipeline(workspaceId: string, input: PipelineCreateInput) {
  const existing = await prisma.pipeline.findFirst({ where: { workspaceId, name: input.name.trim() } })
  if (existing) {
    return prisma.pipeline.findFirstOrThrow({
      where: { id: existing.id },
      include: { stages: { orderBy: { position: 'asc' } } },
    })
  }
  const total = await prisma.pipeline.count({ where: { workspaceId } })
  const stages = input.stages?.map((stage) => stage.trim()).filter(Boolean) ?? [...DEFAULT_STAGES]
  return prisma.pipeline.create({
    data: {
      workspaceId,
      name: input.name.trim(),
      isDefault: total === 0,
      stages: {
        create: stages.map((name, position) => ({ name, position })),
      },
    },
    include: { stages: { orderBy: { position: 'asc' } } },
  })
}

// ---------------------------------------------------------------------------
// Negocios
// ---------------------------------------------------------------------------

export async function listDeals(workspaceId: string): Promise<DealItem[]> {
  return prisma.deal.findMany({
    where: { workspaceId },
    include: dealInclude,
    orderBy: { createdAt: 'desc' },
  })
}

export async function getDeal(workspaceId: string, id: string): Promise<DealItem | null> {
  return prisma.deal.findFirst({ where: { id, workspaceId }, include: dealInclude })
}

async function resolveCreateDealData(workspaceId: string, input: DealCreateInput): Promise<Prisma.DealUncheckedCreateInput> {
  await assertContact(workspaceId, input.contactId)
  await assertCompany(workspaceId, input.companyId)
  await assertUser(workspaceId, input.ownerId)
  let stage = await assertStage(workspaceId, input.stageId)
  if (!stage) {
    const pipeline = await ensureDefaultPipeline(workspaceId)
    const first = pipeline.stages[0]
    if (!first) throw new HttpError(400, 'El pipeline no tiene etapas', 'INVALID_STAGE')
    stage = { id: first.id, pipelineId: pipeline.id }
  }
  return {
    workspaceId,
    pipelineId: stage.pipelineId,
    stageId: stage.id,
    title: input.title.trim(),
    description: clean(input.description),
    contactId: input.contactId || null,
    companyId: input.companyId || null,
    ownerId: input.ownerId || null,
    amountCents: input.amountCents ?? null,
    currency: input.currency || 'MXN',
    status: input.status,
    expectedCloseAt: input.expectedCloseAt ?? null,
  }
}

export async function createDeal(workspaceId: string, input: DealCreateInput): Promise<DealItem> {
  const data = await resolveCreateDealData(workspaceId, input)
  return prisma.deal.create({ data, include: dealInclude })
}

export async function updateDeal(
  workspaceId: string,
  id: string,
  input: DealUpdateInput,
): Promise<DealItem> {
  const existing = await prisma.deal.findFirst({ where: { id, workspaceId }, select: { id: true } })
  if (!existing) throw new HttpError(404, 'Negocio no encontrado', 'NOT_FOUND')

  if (input.contactId !== undefined) await assertContact(workspaceId, input.contactId)
  if (input.companyId !== undefined) await assertCompany(workspaceId, input.companyId)
  if (input.ownerId !== undefined) await assertUser(workspaceId, input.ownerId)
  const stage = input.stageId !== undefined ? await assertStage(workspaceId, input.stageId) : null

  const data: Prisma.DealUncheckedUpdateInput = {}
  if (input.title !== undefined) data.title = input.title.trim()
  if (input.description !== undefined) data.description = clean(input.description)
  if (input.contactId !== undefined) data.contactId = input.contactId || null
  if (input.companyId !== undefined) data.companyId = input.companyId || null
  if (input.ownerId !== undefined) data.ownerId = input.ownerId || null
  if (input.amountCents !== undefined) data.amountCents = input.amountCents
  if (input.currency !== undefined) data.currency = input.currency
  if (input.expectedCloseAt !== undefined) data.expectedCloseAt = input.expectedCloseAt
  if (stage) {
    data.stageId = stage.id
    data.pipelineId = stage.pipelineId
  }
  if (input.status !== undefined) {
    data.status = input.status
    if (input.status === 'WON' || input.status === 'LOST') data.closedAt = new Date()
    if (input.status === 'OPEN') data.closedAt = null
  }

  return prisma.deal.update({ where: { id }, data, include: dealInclude })
}

/** Mueve un negocio de etapa (tablero kanban). Valida que la etapa sea del workspace. */
export async function moveDeal(workspaceId: string, id: string, stageId: string): Promise<DealItem> {
  const stage = await assertStage(workspaceId, stageId)
  if (!stage) throw new HttpError(404, 'Etapa no encontrada', 'NOT_FOUND')
  const existing = await prisma.deal.findFirst({ where: { id, workspaceId }, select: { id: true } })
  if (!existing) throw new HttpError(404, 'Negocio no encontrado', 'NOT_FOUND')
  return prisma.deal.update({
    where: { id },
    data: { stageId: stage.id, pipelineId: stage.pipelineId },
    include: dealInclude,
  })
}

export async function deleteDeal(workspaceId: string, id: string): Promise<void> {
  const result = await prisma.deal.deleteMany({ where: { id, workspaceId } })
  if (result.count === 0) throw new HttpError(404, 'Negocio no encontrado', 'NOT_FOUND')
}

// ---------------------------------------------------------------------------
// Tareas
// ---------------------------------------------------------------------------

export interface TaskFilters {
  status?: string
  assigneeId?: string
  overdue?: boolean
}

export async function listTasks(workspaceId: string, filters: TaskFilters = {}): Promise<TaskItem[]> {
  const where: Prisma.TaskWhereInput = { workspaceId }
  if (filters.status) where.status = filters.status
  if (filters.assigneeId) where.assigneeId = filters.assigneeId
  if (filters.overdue) {
    where.dueAt = { lt: new Date() }
    where.status = { not: 'DONE' }
  }
  return prisma.task.findMany({ where, include: taskInclude, orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }] })
}

export async function getTask(workspaceId: string, id: string): Promise<TaskItem | null> {
  return prisma.task.findFirst({ where: { id, workspaceId }, include: taskInclude })
}

export async function createTask(workspaceId: string, input: TaskCreateInput): Promise<TaskItem> {
  await assertContact(workspaceId, input.contactId)
  await assertCompany(workspaceId, input.companyId)
  await assertDeal(workspaceId, input.dealId)
  await assertUser(workspaceId, input.assigneeId)
  return prisma.task.create({
    data: {
      workspaceId,
      title: input.title.trim(),
      description: clean(input.description),
      status: input.status,
      priority: input.priority,
      dueAt: input.dueAt ?? null,
      assigneeId: input.assigneeId || null,
      contactId: input.contactId || null,
      companyId: input.companyId || null,
      dealId: input.dealId || null,
      conversationId: input.conversationId || null,
      completedAt: input.status === 'DONE' ? new Date() : null,
    },
    include: taskInclude,
  })
}

export async function updateTask(workspaceId: string, id: string, input: TaskUpdateInput): Promise<TaskItem> {
  const existing = await prisma.task.findFirst({ where: { id, workspaceId }, select: { id: true, status: true } })
  if (!existing) throw new HttpError(404, 'Tarea no encontrada', 'NOT_FOUND')
  if (input.contactId !== undefined) await assertContact(workspaceId, input.contactId)
  if (input.companyId !== undefined) await assertCompany(workspaceId, input.companyId)
  if (input.dealId !== undefined) await assertDeal(workspaceId, input.dealId)
  if (input.assigneeId !== undefined) await assertUser(workspaceId, input.assigneeId)

  const data: Prisma.TaskUncheckedUpdateInput = {}
  if (input.title !== undefined) data.title = input.title.trim()
  if (input.description !== undefined) data.description = clean(input.description)
  if (input.priority !== undefined) data.priority = input.priority
  if (input.dueAt !== undefined) data.dueAt = input.dueAt
  if (input.assigneeId !== undefined) data.assigneeId = input.assigneeId || null
  if (input.contactId !== undefined) data.contactId = input.contactId || null
  if (input.companyId !== undefined) data.companyId = input.companyId || null
  if (input.dealId !== undefined) data.dealId = input.dealId || null
  if (input.conversationId !== undefined) data.conversationId = input.conversationId || null
  if (input.status !== undefined) {
    data.status = input.status
    data.completedAt = input.status === 'DONE' ? new Date() : null
  }
  return prisma.task.update({ where: { id }, data, include: taskInclude })
}

export async function deleteTask(workspaceId: string, id: string): Promise<void> {
  const result = await prisma.task.deleteMany({ where: { id, workspaceId } })
  if (result.count === 0) throw new HttpError(404, 'Tarea no encontrada', 'NOT_FOUND')
}

// ---------------------------------------------------------------------------
// Etiquetas
// ---------------------------------------------------------------------------

export async function listTags(workspaceId: string) {
  return prisma.tag.findMany({
    where: { workspaceId },
    orderBy: { name: 'asc' },
    include: { _count: { select: { contacts: true, conversations: true } } },
  })
}

export async function createTag(workspaceId: string, input: TagCreateInput) {
  const existing = await prisma.tag.findFirst({ where: { workspaceId, name: input.name } })
  if (existing) throw new HttpError(409, 'Ya existe una etiqueta con ese nombre', 'CONFLICT')
  return prisma.tag.create({
    data: { workspaceId, name: input.name, color: input.color },
  })
}

export async function deleteTag(workspaceId: string, id: string): Promise<void> {
  const result = await prisma.tag.deleteMany({ where: { id, workspaceId } })
  if (result.count === 0) throw new HttpError(404, 'Etiqueta no encontrada', 'NOT_FOUND')
}

// ---------------------------------------------------------------------------
// Actividades
// ---------------------------------------------------------------------------

export interface ActivityFilters {
  contactId?: string
  companyId?: string
  dealId?: string
}

export async function listActivities(
  workspaceId: string,
  filters: ActivityFilters = {},
): Promise<ActivityItem[]> {
  const where: Prisma.ActivityWhereInput = { workspaceId }
  if (filters.contactId) where.contactId = filters.contactId
  if (filters.companyId) where.companyId = filters.companyId
  if (filters.dealId) where.dealId = filters.dealId
  return prisma.activity.findMany({
    where,
    include: activityInclude,
    orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    take: 200,
  })
}

export async function createActivity(
  workspaceId: string,
  actorId: string,
  input: ActivityCreateInput,
): Promise<ActivityItem> {
  await assertContact(workspaceId, input.contactId)
  await assertCompany(workspaceId, input.companyId)
  await assertDeal(workspaceId, input.dealId)
  return prisma.activity.create({
    data: {
      workspaceId,
      actorId,
      type: input.type,
      subject: clean(input.subject),
      body: input.body.trim(),
      contactId: input.contactId || null,
      companyId: input.companyId || null,
      dealId: input.dealId || null,
    },
    include: activityInclude,
  })
}

// ---------------------------------------------------------------------------
// Opciones para formularios
// ---------------------------------------------------------------------------

export async function listContactOptions(workspaceId: string) {
  return prisma.contact.findMany({
    where: { workspaceId },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  })
}

export async function listCompanyOptions(workspaceId: string) {
  return prisma.company.findMany({
    where: { workspaceId },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  })
}

export async function listWorkspaceUsers(workspaceId: string) {
  return prisma.user.findMany({
    where: { isActive: true, memberships: { some: { workspaceId, isActive: true } } },
    select: { id: true, name: true, email: true },
    orderBy: { name: 'asc' },
  })
}
