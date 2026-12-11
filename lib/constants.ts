/** Valores canónicos. Los enums de Prisma se modelan como String: esta es su única fuente de verdad. */

export const ROLES = ['OWNER', 'ADMIN', 'AGENT'] as const
export type Role = (typeof ROLES)[number]

export const CHANNEL_IDS = [
  'WHATSAPP',
  'INSTAGRAM',
  'MESSENGER',
  'TELEGRAM',
  'EMAIL',
  'SMS',
  'LINE',
  'VOICE',
] as const
export type ChannelId = (typeof CHANNEL_IDS)[number]

export const CHANNEL_STATUSES = ['DISCONNECTED', 'CONNECTING', 'CONNECTED', 'ERROR', 'EXPIRED', 'DEMO'] as const
export const CONVERSATION_STATUSES = ['OPEN', 'PENDING', 'RESOLVED', 'CLOSED'] as const
export const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const
export const MESSAGE_DIRECTIONS = ['INBOUND', 'OUTBOUND'] as const
export const SENDER_TYPES = ['CONTACT', 'AGENT', 'BOT', 'SYSTEM'] as const
export const MESSAGE_TYPES = ['TEXT', 'IMAGE', 'AUDIO', 'VIDEO', 'FILE', 'LOCATION', 'STICKER', 'TEMPLATE'] as const
export const MESSAGE_STATUSES = ['QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED'] as const
export const DEAL_STATUSES = ['OPEN', 'WON', 'LOST'] as const
export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED'] as const
export const ARTICLE_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const
export const SUGGESTION_KINDS = ['REPLY', 'SUMMARY', 'CLASSIFICATION', 'TAGS', 'SENTIMENT', 'IMPROVE'] as const
export const CONVERSATION_MODES = ['AUTOMATIC', 'HUMAN'] as const
export const MESSAGE_ORIGINS = ['HUMAN', 'AGENT', 'AUTOMATION', 'API', 'BOT'] as const
export const TEAM_ROLES = ['LEAD', 'MEMBER'] as const
export const AUTOMATION_ACTIONS = ['NOTIFY_WEBHOOK', 'FIXED_REPLY', 'TAG_CONVERSATION'] as const
export const WEBHOOK_EVENTS = ['message.created', 'message.updated', 'conversation.updated'] as const
export const API_KEY_SCOPES = ['read', 'write', 'webhook'] as const

export const STATUS_LABELS: Record<string, string> = {
  OPEN: 'Abierta',
  PENDING: 'Pendiente',
  RESOLVED: 'Resuelta',
  CLOSED: 'Cerrada',
  DISCONNECTED: 'Sin conectar',
  CONNECTING: 'Conectando',
  CONNECTED: 'Conectado',
  ERROR: 'Con error',
  EXPIRED: 'Expirado',
  DEMO: 'Demo',
  LOW: 'Baja',
  NORMAL: 'Normal',
  HIGH: 'Alta',
  URGENT: 'Urgente',
  TODO: 'Pendiente',
  IN_PROGRESS: 'En curso',
  DONE: 'Hecha',
  CANCELLED: 'Cancelada',
  DRAFT: 'Borrador',
  PUBLISHED: 'Publicado',
  ARCHIVED: 'Archivado',
  WON: 'Ganado',
  LOST: 'Perdido',
  AUTOMATIC: 'Automático',
  HUMAN: 'Humano',
  API: 'API',
  BOT: 'Bot',
  NOTIFY_WEBHOOK: 'Notificar webhook',
  FIXED_REPLY: 'Respuesta fija',
  TAG_CONVERSATION: 'Etiquetar conversación',
}

export interface SetupFieldDef {
  key: string
  label: string
  type: 'text' | 'password' | 'select'
  required: boolean
  help?: string
}

export interface ChannelDef {
  id: ChannelId
  label: string
  tagline: string
  description: string
  docsUrl: string
  accent: string
  fields: SetupFieldDef[]
  steps: string[]
}

export const CHANNELS: ChannelDef[] = [
  {
    id: 'WHATSAPP',
    label: 'WhatsApp Business',
    tagline: 'Cloud API',
    description: 'Mensajes y llamadas a través del número de negocio de WhatsApp.',
    docsUrl: 'https://developers.facebook.com/docs/whatsapp/cloud-api/get-started',
    accent: '#25D366',
    fields: [
      { key: 'accessToken', label: 'Token de acceso', type: 'password', required: true, help: 'Token de usuario del sistema con permisos whatsapp_business_messaging.' },
      { key: 'phoneNumberId', label: 'Phone Number ID', type: textLike(), required: true, help: 'ID del número de teléfono en Meta Business Manager.' },
      { key: 'businessAccountId', label: 'WABA ID', type: 'text', required: false },
      { key: 'appSecret', label: 'App Secret', type: 'password', required: false, help: 'Necesario para verificar la firma X-Hub-Signature-256.' },
      { key: 'verifyToken', label: 'Verify token', type: 'text', required: false, help: 'Token propio para el challenge GET de Meta.' },
    ],
    steps: [
      'Crea una app de tipo Business y añade el producto WhatsApp.',
      'Vincula tu WABA y un número de negocio verificado.',
      'Genera un token de larga duración para un usuario del sistema.',
      'Copia la URL de webhook de esta pantalla y suscribe el campo messages.',
    ],
  },
  {
    id: 'INSTAGRAM',
    label: 'Instagram',
    tagline: 'Messaging API',
    description: 'DMs e historias de una cuenta Professional de Instagram.',
    docsUrl: 'https://developers.facebook.com/docs/instagram-messaging/overview',
    accent: '#E1306C',
    fields: [
      { key: 'accessToken', label: 'Access token', type: 'password', required: true },
      { key: 'accountId', label: 'Instagram Account ID', type: 'text', required: true },
      { key: 'appSecret', label: 'App Secret', type: 'password', required: false },
    ],
    steps: ['Usa una cuenta Professional.', 'Configura Instagram Login o vincula una Facebook Page.', 'Suscribe la cuenta al campo messages.'],
  },
  {
    id: 'MESSENGER',
    label: 'Messenger',
    tagline: 'Facebook Page',
    description: 'Mensajes de tu página de Facebook.',
    docsUrl: 'https://developers.facebook.com/docs/messenger-platform/getting-started/quick-start',
    accent: '#1877F2',
    fields: [
      { key: 'pageId', label: 'Page ID', type: 'text', required: true },
      { key: 'accessToken', label: 'Page access token', type: 'password', required: true },
      { key: 'appSecret', label: 'App Secret', type: 'password', required: false },
    ],
    steps: ['Crea una app con el producto Messenger.', 'Obtén un Page Access Token.', 'Suscribe la página al campo messages.'],
  },
  {
    id: 'TELEGRAM',
    label: 'Telegram',
    tagline: 'Bot API',
    description: 'Bot de Telegram con webhook y token secreto.',
    docsUrl: 'https://core.telegram.org/bots/api',
    accent: '#229ED9',
    fields: [
      { key: 'botToken', label: 'Bot token', type: 'password', required: true, help: 'El token que te da @BotFather.' },
      { key: 'webhookSecret', label: 'Webhook secret', type: 'text', required: false, help: 'Se envía en X-Telegram-Bot-Api-Secret-Token.' },
      { key: 'botUsername', label: 'Bot username', type: 'text', required: false },
    ],
    steps: ['Crea el bot con @BotFather.', 'Pega el token aquí.', 'Registra el webhook con el botón "Probar y registrar".'],
  },
  {
    id: 'EMAIL',
    label: 'Email',
    tagline: 'Resend / Postmark / IMAP',
    description: 'Conversaciones por correo con hilos y respuestas desde el inbox.',
    docsUrl: 'https://developers.google.com/gmail/api/guides/push',
    accent: '#F97316',
    fields: [
      { key: 'provider', label: 'Proveedor', type: 'select', required: true, help: 'resend | postmark | imap' },
      { key: 'apiKey', label: 'API key', type: 'password', required: false },
      { key: 'fromAddress', label: 'Dirección de envío', type: 'text', required: true },
      { key: 'inboxAddress', label: 'Buzón de entrada', type: 'text', required: false },
      { key: 'webhookSecret', label: 'Secreto del webhook', type: 'password', required: false },
    ],
    steps: ['Configura SPF, DKIM y DMARC en tu dominio.', 'Crea la API key del proveedor.', 'Apunta el webhook de entrada a esta app.'],
  },
  {
    id: 'SMS',
    label: 'SMS',
    tagline: 'Twilio',
    description: 'SMS entrantes y salientes desde un número E.164.',
    docsUrl: 'https://www.twilio.com/docs/messaging/api',
    accent: '#F22B2B',
    fields: [
      { key: 'accountSid', label: 'Account SID', type: 'text', required: true },
      { key: 'authToken', label: 'Auth token', type: 'password', required: true },
      { key: 'fromNumber', label: 'Número de envío', type: 'text', required: true, help: 'Formato E.164, p. ej. +15551234567.' },
    ],
    steps: ['Compra un número en Twilio.', 'Configura el webhook de mensajería entrante.', 'Registra A2P 10DLC si envías a EE. UU.'],
  },
  {
    id: 'LINE',
    label: 'LINE',
    tagline: 'Messaging API',
    description: 'Mensajes de un LINE Official Account.',
    docsUrl: 'https://developers.line.biz/en/docs/messaging-api/overview/',
    accent: '#06C755',
    fields: [
      { key: 'channelId', label: 'Channel ID', type: 'text', required: true },
      { key: 'channelSecret', label: 'Channel secret', type: 'password', required: true },
      { key: 'accessToken', label: 'Channel access token', type: 'password', required: true },
    ],
    steps: ['Crea un LINE Official Account.', 'Activa la Messaging API.', 'Configura el webhook y desactiva "Auto-reply".'],
  },
  {
    id: 'VOICE',
    label: 'Voz',
    tagline: 'Twilio Voice',
    description: 'Llamadas entrantes y salientes con grabación y transcripción.',
    docsUrl: 'https://www.twilio.com/docs/voice/api',
    accent: '#111111',
    fields: [
      { key: 'accountSid', label: 'Account SID', type: 'text', required: true },
      { key: 'authToken', label: 'Auth token', type: 'password', required: true },
      { key: 'fromNumber', label: 'Número de llamada', type: 'text', required: true },
    ],
    steps: ['Configura un número con voz entrante.', 'Apunta el webhook de voz a esta app.', 'Opcionalmente activa la transcripción.'],
  },
]

// Pequeño ayudante para no repetir el literal 'text' en las definiciones.
function textLike(): 'text' {
  return 'text'
}

export const CHANNEL_MAP: Record<string, ChannelDef> = Object.fromEntries(CHANNELS.map((c) => [c.id, c]))

export const AI_PROVIDERS = ['openrouter', 'openai', 'anthropic', 'ollama', 'custom'] as const

export const JOB_KINDS = [
  'SEND_MESSAGE',
  'AI_SUGGESTION',
  'INDEX_ARTICLE',
  'SYNC_CHANNEL',
  'DAILY_METRICS',
  'WEBHOOK_DELIVERY',
  'RUN_AUTOMATION',
  'PROCESS_INBOUND_NOTIFICATION',
] as const
