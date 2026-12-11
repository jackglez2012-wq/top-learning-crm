import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { CHANNELS } from '../lib/constants'

const prisma = new PrismaClient()

async function main() {
  const passwordHash = await bcrypt.hash('admin123', 10)

  const workspace = await prisma.workspace.upsert({
    where: { slug: 'mi-empresa' },
    update: { name: 'Mi Empresa' },
    create: { id: 'ws_demo', name: 'Mi Empresa', slug: 'mi-empresa' },
  })

  await prisma.user.upsert({
    where: { email: 'admin@conversa.local' },
    update: { name: 'Administrador', passwordHash, isActive: true },
    create: { id: 'user_admin', name: 'Administrador', email: 'admin@conversa.local', passwordHash },
  })

  await prisma.membership.upsert({
    where: { workspaceId_userId: { workspaceId: workspace.id, userId: 'user_admin' } },
    update: { role: 'OWNER', isActive: true },
    create: { workspaceId: workspace.id, userId: 'user_admin', role: 'OWNER' },
  })

  for (const tag of [
    { name: 'Ventas', color: '#F97316' },
    { name: 'Soporte', color: '#3F3F46' },
    { name: 'Urgente', color: '#DC2626' },
  ]) {
    await prisma.tag.upsert({
      where: { workspaceId_name: { workspaceId: workspace.id, name: tag.name } },
      update: {},
      create: { workspaceId: workspace.id, ...tag },
    })
  }

  const pipeline = await prisma.pipeline.upsert({
    where: { workspaceId_name: { workspaceId: workspace.id, name: 'Ventas' } },
    update: {},
    create: { workspaceId: workspace.id, name: 'Ventas', isDefault: true },
  })

  const stages = ['Nuevo', 'En contacto', 'Propuesta', 'Ganado']
  for (const [index, name] of stages.entries()) {
    await prisma.pipelineStage.upsert({
      where: { pipelineId_position: { pipelineId: pipeline.id, position: index } },
      update: { name },
      create: { pipelineId: pipeline.id, name, position: index },
    })
  }

  for (const channel of CHANNELS) {
    const identifier: Record<string, string> = {
      WHATSAPP: 'demo-phone-number-id',
      INSTAGRAM: 'demo-instagram-account',
      MESSENGER: 'demo-page-id',
      TELEGRAM: '@demo_bot',
      EMAIL: 'soporte@miempresa.com',
      SMS: '+15550000000',
      LINE: 'demo-channel-id',
      VOICE: '+15550000000',
    }
    await prisma.channelIntegration.upsert({
      where: {
        workspaceId_channel_identifier: { workspaceId: workspace.id, channel: channel.id, identifier: identifier[channel.id] },
      },
      update: {},
      create: {
        workspaceId: workspace.id,
        channel: channel.id,
        name: channel.label,
        identifier: identifier[channel.id],
        status: 'DISCONNECTED',
        webhookToken: `demo-${channel.id.toLowerCase()}-token`,
      },
    })
  }

  const telegram = await prisma.channelIntegration.findFirstOrThrow({
    where: { workspaceId: workspace.id, channel: 'TELEGRAM' },
  })

  const contact = await prisma.contact.upsert({
    where: { id: 'contact_demo' },
    update: {},
    create: {
      id: 'contact_demo',
      workspaceId: workspace.id,
      name: 'Ana García',
      email: 'ana@ejemplo.com',
      phone: '+5215512345678',
      notes: 'Cliente de prueba. Preguntó por su pedido.',
    },
  })

  await prisma.contactIdentifier.upsert({
    where: {
      workspaceId_channel_externalId: { workspaceId: workspace.id, channel: 'TELEGRAM', externalId: 'demo-chat-1' },
    },
    update: {},
    create: {
      workspaceId: workspace.id,
      contactId: contact.id,
      integrationId: telegram.id,
      channel: 'TELEGRAM',
      externalId: 'demo-chat-1',
      displayName: 'Ana García',
    },
  })

  const conversation = await prisma.conversation.upsert({
    where: { integrationId_externalId: { integrationId: telegram.id, externalId: 'demo-chat-1' } },
    update: {},
    create: {
      workspaceId: workspace.id,
      integrationId: telegram.id,
      contactId: contact.id,
      externalId: 'demo-chat-1',
      status: 'OPEN',
      priority: 'NORMAL',
      subject: 'Consulta sobre pedido',
      unreadCount: 1,
    },
  })

  const existingMessages = await prisma.message.count({ where: { conversationId: conversation.id } })
  if (existingMessages === 0) {
    await prisma.message.create({
      data: {
        workspaceId: workspace.id,
        conversationId: conversation.id,
        integrationId: telegram.id,
        direction: 'INBOUND',
        senderType: 'CONTACT',
        body: '¡Hola! ¿Podrían ayudarme con el estado de mi pedido?',
        status: 'DELIVERED',
      },
    })
    await prisma.message.create({
      data: {
        workspaceId: workspace.id,
        conversationId: conversation.id,
        integrationId: telegram.id,
        senderId: 'user_admin',
        direction: 'OUTBOUND',
        senderType: 'AGENT',
        body: '¡Claro! Cuéntame tu número de pedido y lo reviso enseguida.',
        status: 'SENT',
      },
    })
  }

  await prisma.collection.upsert({
    where: { workspaceId_slug: { workspaceId: workspace.id, slug: 'general' } },
    update: {},
    create: { workspaceId: workspace.id, name: 'General', slug: 'general', description: 'Preguntas frecuentes' },
  })

  await prisma.article.upsert({
    where: { workspaceId_locale_slug: { workspaceId: workspace.id, locale: 'es', slug: 'primeros-pasos' } },
    update: {},
    create: {
      workspaceId: workspace.id,
      authorId: 'user_admin',
      title: 'Primeros pasos',
      slug: 'primeros-pasos',
      excerpt: 'Cómo empezar a usar tu CRM conversacional.',
      body: '# Primeros pasos\n\nBienvenido. Configura tus canales en **Integraciones** y empieza a responder desde el inbox.\n\n## Consejos\n\n- Responde desde el inbox unificado.\n- Usa etiquetas para organizar.\n- Activa la IA cuando quieras sugerencias.',
      status: 'PUBLISHED',
      publishedAt: new Date(),
    },
  })

  await prisma.aiSetting.upsert({
    where: { workspaceId: workspace.id },
    update: {},
    create: { workspaceId: workspace.id, enabled: false, provider: 'openrouter', model: 'meta/muse-ember-1.1:free', features: { suggestions: true, summary: true, classification: true, rag: true, chat: true } },
  })

  await prisma.activity.upsert({
    where: { id: 'activity_demo' },
    update: {},
    create: {
      id: 'activity_demo',
      workspaceId: workspace.id,
      type: 'NOTE',
      subject: 'Cliente potencial',
      body: 'Ana preguntó por el estado de su pedido.',
      contactId: contact.id,
      actorId: 'user_admin',
    },
  })

  console.log('Seed listo. Usuario: admin@conversa.local / contraseña: admin123')
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
