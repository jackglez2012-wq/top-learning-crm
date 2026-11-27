# Arquitectura — CRM conversacional propio (proyecto "Top Learning")

> Documento de diseño vivo. Stack: **Next.js 15 (App Router) + TypeScript + Tailwind + Prisma**.
> Persistencia local: **SQLite**. Producción (Vercel): **PostgreSQL / Neon**, con conmutación documentada más abajo.
> Este documento es la única fuente de verdad para que otro agente implemente el sistema desde cero. Código de aplicación: **ninguno** fuera de los contratos/ejemplos de interfaz incluidos aquí.

---

## 1. Principios de diseño y decisiones

### 1.1 Principios rectores

1. **Un solo inbox, N canales.** No existe "inbox de WhatsApp" ni "inbox de email". Hay una sola tabla `Conversation` con un discriminador `channelIntegrationId`. Cualquier filtro (canal, estado, agente, etiqueta) es una query sobre esa tabla.
2. **El canal es un adapter, no una rama condicional.** Todo código específico de un proveedor vive en `channels/<canal>/`. El core (inbox, CRM, IA, reportes) nunca importa SDKs de proveedores.
3. **Idempotencia por diseño.** Todo webhook se deduplica por `(integrationId, externalId)`. Reintentos del proveedor, cron repetido o reenvío manual no deben duplicar mensajes, contactos ni tareas.
4. **Paridad SQLite ↔ PostgreSQL.** El esquema se escribe una sola vez con reglas de portabilidad estrictas (ver 1.3). El cambio de base de datos no debe cambiar modelos ni lógica de negocio.
5. **Seguridad por defecto.** Credenciales cifradas en reposo, verificación de firma antes de confiar en un payload, secrets nunca en logs, autorización en cada ruta (no solo en la UI).
6. **Async primero.** La request del webhook devuelve `200` rápido; normalización pesada, envíos, IA e indexación se hacen en trabajos duraderos (`Job`).
7. **IA desacoplada y opcional.** El producto funciona 100% sin IA. El módulo es un proveedor intercambiable detrás de una interfaz, activable por workspace y ejecutado fuera del request path.
8. **Complejidad progresiva.** MVP monocapa (Next.js route handlers + server actions). Extraer un backend separado solo si aparece un requisito real (ver 1.2).
9. **Convenciones.** Código en inglés, UI en español. Todas las fechas se guardan en UTC (ISO-8601). Dinero en **centavos** (`Int`, `amountCents`). Locale por defecto `es`, zona horaria por workspace (default `America/Mexico_City`).

### 1.2 Decisiones y alternativas descartadas

| Decisión | Razón | Alternativa descartada | Por qué se descartó |
|---|---|---|---|
| Next.js 15 App Router full-stack (Route Handlers + Server Actions) | Un solo deploy, un solo tipo, tipado end-to-end con Prisma, ideal para uso personal y empresa pequeña. Webhooks y SSE caben en Route Handlers. | Backend separado NestJS/Express + frontend Next | Duplica despliegues, CORS, autenticación y tipos; sobreingeniería para el alcance. Se documenta la ruta de extracción: mover `services/` + `channels/` a `packages/core` cuando haga falta. |
| Prisma como única capa de acceso | Genera tipos, migraciones portables y funciona igual en SQLite y Postgres. | Drizzle / SQL crudo | Menos maduro para migraciones multi-proveedor en el momento de inicio; SQL crudo obligaría a mantener dos dialectos. |
| SQLite en local, Neon en Vercel | Arranque sin infraestructura, `file:./dev.db`, sin Docker. Neon ofrece branching y pool para serverless. | SQLite también en Vercel | El filesystem de Vercel es efímero y de solo lectura; `dev.db` se perdería en cada deploy. **Documentado: SQLite es solo desarrollo/pruebas.** |
| Un único modelo `Conversation` con `channelIntegrationId` | Filtros y reportes unificados por construcción; un agente ve todo desde una cola. | Una tabla por canal (`WaConversation`, `EmailThread`, …) | Rompe el inbox unificado, multiplica queries y hace imposible un pipeline/CRM común. |
| Adaptadores con registro + interfaz única (`ChannelAdapter`) | Añadir un canal = añadir una carpeta + registrar en `registry.ts`; el core no cambia. | Un `switch(channel)` gigante en el webhook | Acoplamiento total, imposible de testear por canal, crece sin control con 8 canales. |
| SDK nativo por proveedor **dentro** del adapter (no en el core) | Firma, reintentos y formatos se resuelven donde corresponden. | Cliente HTTP genérico para todos los canales | Reimplementar sockets de firma, OAuth y peculiaridades (templates de WhatsApp, hilos de email, reply token de LINE) es costoso y frágil. |
| Credenciales cifradas en DB (AES-256-GCM), variables de entorno solo como bootstrap/ fallback | Permite múltiples cuentas por canal y por workspace, y rotación sin redeploy. | Secrets en variables de entorno por canal | No escala a multi-workspace ni a varias cuentas del mismo canal; rotar exige redeploy. |
| Auth.js (NextAuth v5) con Credentials + JWT + `Membership` por workspace | Multiusuario simple, sesiones stateless compatibles con serverless, roles por workspace. | Clerk / Auth0 / Firebase Auth | Coste y lock-in para un proyecto personal; además el rol debe ser por workspace, no global. |
| Roles `OWNER / ADMIN / AGENT` (sin matriz de permisos fina) | Suficiente para "multi-usuario simple". | RBAC/ABAC granular con recursos y scopes | Complejidad desproporcionada en el MVP. Se deja `AuditLog` y la puerta `assertRole()` para crecer después. |
| SSE (`EventSource`) + polling de respaldo | SSE funciona en Route Handlers; el polling garantiza consistencia en serverless donde no hay memoria compartida. | WebSockets propios | Requieren servidor persistente; no funcionan en Vercel Functions sin proveedor externo. |
| Cola durable en DB (`Job`) + disparador externo (QStash/Inngest/Trigger.dev) y Vercel Cron | Reintentos, backoff y dead-letter auditables; sobrevive a reinicios de functions. | `setTimeout` / promesas en background | Las funciones serverless se congelan al responder; el trabajo se pierde. |
| IA en jobs, con caché en `AiSuggestion` | Sin latencia en la bandeja, coste controlado, auditoría de lo aceptado/descartado. | Llamada sincrónica al abrir cada conversación | Latencia impredecible, coste por re-render y mal UX offline. |
| RAG con `KnowledgeChunk` + búsqueda vectorial en JS (SQLite) y pgvector (Postgres) | Misma interfaz en ambos entornos; el fallback por palabras clave evita bloquear el MVP. | Índice vectorial externo (Pinecone) desde el día 1 | Coste y dependencia antes de tener corpus; se documenta como evolución. |

### 1.3 Reglas de portabilidad SQLite → PostgreSQL (obligatorias en el esquema)

- **Sin `Decimal`**: usar `Int` en centavos. PostgreSQL después puede migrar a `BigInt` si hace falta.
- **Sin arrays nativos**: listas (adjuntos, atributos, embeddings) van en `Json` o en tablas de unión.
- **Sin tipos `@db.*` específicos de proveedor** en el esquema canónico.
- **Enums**: se declaran en Prisma. Si la versión de Prisma instalada no los soporta en SQLite, se cambian por `String` con constantes en `lib/constants.ts` y validación Zod; **el modelo conceptual no cambia**. En Postgres se mantienen como enums nativos.
- **Índices sobre `Json`**: no se crean; si se necesita búsqueda por atributo, se extrae a columna dedicada.
- **`directUrl` solo en el esquema Postgres** (para `prisma migrate deploy` con Neon pooler).
- **Procedimiento de conmutación**: `scripts/db-provider.ts` genera `prisma/schema.postgres.prisma` desde `prisma/schema.prisma` sustituyendo solo el bloque `datasource`. En local: `npm run dev`. En Vercel: `npm run db:postgres && prisma migrate deploy --schema prisma/schema.postgres.prisma`. Ver §8.

---

## 2. Esquema de datos (modelo Prisma propuesto)

> Archivo: `prisma/schema.prisma` (canónico, SQLite). No incluye lógica de negocio; es el contrato de persistencia.

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

// ---------- Enums ----------

enum Role            { OWNER ADMIN AGENT }
enum Channel         { WHATSAPP INSTAGRAM MESSENGER TELEGRAM EMAIL SMS LINE VOICE }
enum IntegrationStatus { DISCONNECTED CONNECTING CONNECTED ERROR EXPIRED }
enum ConversationStatus { OPEN PENDING RESOLVED CLOSED }
enum Priority        { LOW NORMAL HIGH URGENT }
enum Direction       { INBOUND OUTBOUND }
enum SenderType      { CONTACT AGENT BOT SYSTEM }
enum MessageType     { TEXT IMAGE AUDIO VIDEO FILE LOCATION STICKER TEMPLATE }
enum MessageStatus   { QUEUED SENT DELIVERED READ FAILED }
enum DealStatus      { OPEN WON LOST }
enum TaskStatus      { TODO IN_PROGRESS DONE CANCELLED }
enum ArticleStatus   { DRAFT PUBLISHED ARCHIVED }
enum ActivityType    { NOTE CALL EMAIL MEETING STATUS_CHANGE }
enum AiKind          { REPLY SUMMARY CLASSIFICATION TAGS SENTIMENT }
enum AiStatus        { PENDING READY ACCEPTED DISCARDED FAILED }
enum JobKind         { SEND_MESSAGE SYNC_CHANNEL FETCH_ATTACHMENT AI_SUGGESTION INDEX_ARTICLE WEBHOOK_DELIVERY SEND_EMAIL }
enum JobStatus       { PENDING PROCESSING SUCCEEDED FAILED DEAD }

// ---------- Identidad y multi-workspace ----------

model Workspace {
  id          String   @id @default(cuid())
  name        String
  slug        String   @unique
  plan        String   @default("FREE")
  timezone    String   @default("America/Mexico_City")
  locale      String   @default("es")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  memberships      Membership[]
  integrations     ChannelIntegration[]
  contacts         Contact[]
  contactIds       ContactIdentifier[]
  companies        Company[]
  tags             Tag[]
  conversations    Conversation[]
  messages         Message[]
  pipelines        Pipeline[]
  deals            Deal[]
  tasks            Task[]
  activities       Activity[]
  collections      Collection[]
  articles         Article[]
  aiSetting        AiSetting?
  aiSuggestions    AiSuggestion[]
  knowledgeChunks  KnowledgeChunk[]
  jobs             Job[]
  outboxEvents     OutboxEvent[]
  dailyMetrics     DailyMetric[]
  auditLogs        AuditLog[]
}

model User {
  id           String   @id @default(cuid())
  name         String
  email        String   @unique
  passwordHash String
  avatarUrl    String?
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  memberships      Membership[]
  assignedConversations Conversation[] @relation("ConversationAssignee")
  sentMessages     Message[]    @relation("MessageSender")
  assignedTasks    Task[]       @relation("TaskAssignee")
  ownedDeals       Deal[]       @relation("DealOwner")
  activities       Activity[]
  authoredArticles Article[]
  auditLogs        AuditLog[]
}

model Membership {
  id          String   @id @default(cuid())
  workspaceId String
  userId      String
  role        Role     @default(AGENT)
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())

  workspace Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([workspaceId, userId])
  @@index([userId])
}

// ---------- Canales ----------

model ChannelIntegration {
  id            String   @id @default(cuid())
  workspaceId   String
  channel       Channel
  name          String                 // alias visible: "Soporte WhatsApp"
  identifier    String                 // phone number ID, page ID, bot username, email, from number...
  credentials   Json                   // SIEMPRE sobrecifrado: { v, ciphertext, iv, authTag }
  config        Json     @default("{}")
  status        IntegrationStatus @default(DISCONNECTED)
  webhookToken  String   @unique @default(cuid()) // secret en la URL del webhook
  lastError     String?
  healthCheckedAt DateTime?
  lastSyncedAt  DateTime?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  workspace     Workspace  @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  conversations Conversation[]
  messages      Message[]
  contactIds    ContactIdentifier[]

  @@unique([workspaceId, channel, identifier])
  @@index([workspaceId, status])
}

// ---------- CRM ----------

model Company {
  id          String   @id @default(cuid())
  workspaceId String
  name        String
  domain      String?
  email       String?
  phone       String?
  address     String?
  notes       String?
  customAttributes Json @default("{}")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  workspace   Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  contacts    Contact[]
  deals       Deal[]
  tasks       Task[]
  activities  Activity[]

  @@unique([workspaceId, domain])
  @@index([workspaceId, name])
}

model Contact {
  id          String   @id @default(cuid())
  workspaceId String
  companyId   String?
  name        String
  email       String?
  phone       String?
  avatarUrl   String?
  locale      String?
  timezone    String?
  notes       String?
  customAttributes Json @default("{}")
  lastSeenAt  DateTime?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  workspace   Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  company     Company?  @relation(fields: [companyId], references: [id], onDelete: SetNull)
  identifiers ContactIdentifier[]
  conversations Conversation[]
  deals       Deal[]
  tasks       Task[]
  activities  Activity[]
  tags        ContactTag[]

  @@index([workspaceId, email])
  @@index([workspaceId, phone])
  @@index([workspaceId, name])
}

model ContactIdentifier {
  id          String   @id @default(cuid())
  workspaceId String
  contactId   String
  integrationId String?
  channel     Channel
  externalId  String              // waUserId / telegramChatId / email normalizado...
  displayName String?
  createdAt   DateTime @default(now())

  workspace   Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  contact     Contact   @relation(fields: [contactId], references: [id], onDelete: Cascade)
  integration ChannelIntegration? @relation(fields: [integrationId], references: [id], onDelete: SetNull)

  @@unique([workspaceId, channel, externalId])
  @@index([contactId])
}

model Tag {
  id          String   @id @default(cuid())
  workspaceId String
  name        String
  color       String   @default("#6366F1")

  workspace   Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  conversations ConversationTag[]
  contacts    ContactTag[]

  @@unique([workspaceId, name])
}

model ConversationTag {
  conversationId String
  tagId          String
  createdAt      DateTime @default(now())

  conversation Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  tag          Tag          @relation(fields: [tagId], references: [id], onDelete: Cascade)

  @@id([conversationId, tagId])
  @@index([tagId])
}

model ContactTag {
  contactId String
  tagId     String

  contact Contact @relation(fields: [contactId], references: [id], onDelete: Cascade)
  tag     Tag     @relation(fields: [tagId], references: [id], onDelete: Cascade)

  @@id([contactId, tagId])
  @@index([tagId])
}

model Pipeline {
  id          String   @id @default(cuid())
  workspaceId String
  name        String
  isDefault   Boolean  @default(false)
  createdAt   DateTime @default(now())

  workspace Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  stages    PipelineStage[]
  deals     Deal[]

  @@unique([workspaceId, name])
}

model PipelineStage {
  id         String  @id @default(cuid())
  pipelineId String
  name       String
  position   Int
  color      String?
  probability Int?

  pipeline Pipeline @relation(fields: [pipelineId], references: [id], onDelete: Cascade)
  deals    Deal[]

  @@unique([pipelineId, position])
}

model Deal {
  id          String   @id @default(cuid())
  workspaceId String
  pipelineId  String
  stageId     String
  contactId   String?
  companyId   String?
  ownerId     String?
  title       String
  description String?
  amountCents Int?
  currency    String   @default("MXN")
  status      DealStatus @default(OPEN)
  expectedCloseAt DateTime?
  closedAt    DateTime?
  customAttributes Json @default("{}")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  workspace Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  pipeline  Pipeline  @relation(fields: [pipelineId], references: [id])
  stage     PipelineStage @relation(fields: [stageId], references: [id])
  contact   Contact?  @relation(fields: [contactId], references: [id], onDelete: SetNull)
  company   Company?  @relation(fields: [companyId], references: [id], onDelete: SetNull)
  owner     User?     @relation("DealOwner", fields: [ownerId], references: [id], onDelete: SetNull)

  @@index([workspaceId, status])
  @@index([stageId])
  @@index([workspaceId, ownerId])
}

model Task {
  id          String   @id @default(cuid())
  workspaceId String
  title       String
  description String?
  status      TaskStatus @default(TODO)
  priority    Priority @default(NORMAL)
  dueAt       DateTime?
  assigneeId  String?
  contactId   String?
  companyId   String?
  dealId      String?
  conversationId String?
  completedAt DateTime?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  workspace    Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  assignee     User?     @relation("TaskAssignee", fields: [assigneeId], references: [id], onDelete: SetNull)
  contact      Contact?  @relation(fields: [contactId], references: [id], onDelete: SetNull)
  company      Company?  @relation(fields: [companyId], references: [id], onDelete: SetNull)
  deal         Deal?     @relation(fields: [dealId], references: [id], onDelete: SetNull)
  conversation Conversation? @relation(fields: [conversationId], references: [id], onDelete: SetNull)

  @@index([workspaceId, status, dueAt])
  @@index([assigneeId, status])
}

model Activity {
  id          String   @id @default(cuid())
  workspaceId String
  type        ActivityType
  subject     String?
  body        String?
  contactId   String?
  companyId   String?
  dealId      String?
  actorId     String?
  occurredAt  DateTime @default(now())

  workspace Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  contact   Contact?  @relation(fields: [contactId], references: [id], onDelete: SetNull)
  company   Company?  @relation(fields: [companyId], references: [id], onDelete: SetNull)
  deal      Deal?     @relation(fields: [dealId], references: [id], onDelete: SetNull)
  actor     User?     @relation(fields: [actorId], references: [id], onDelete: SetNull)

  @@index([workspaceId, occurredAt])
  @@index([contactId, occurredAt])
}

// ---------- Inbox unificado ----------

model Conversation {
  id            String   @id @default(cuid())
  workspaceId   String
  integrationId String
  contactId     String
  assigneeId    String?
  externalId    String?            // thread/chat id del proveedor
  status        ConversationStatus @default(OPEN)
  priority      Priority @default(NORMAL)
  subject       String?
  unreadCount   Int      @default(0)
  firstReplyAt  DateTime?
  resolvedAt    DateTime?
  closedAt      DateTime?
  lastMessageAt DateTime @default(now())
  metadata      Json     @default("{}")
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  workspace   Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  integration ChannelIntegration @relation(fields: [integrationId], references: [id])
  contact     Contact   @relation(fields: [contactId], references: [id])
  assignee    User?     @relation("ConversationAssignee", fields: [assigneeId], references: [id], onDelete: SetNull)
  messages    Message[]
  tags        ConversationTag[]
  tasks       Task[]
  suggestions AiSuggestion[]

  @@unique([integrationId, externalId])
  @@index([workspaceId, status, lastMessageAt])
  @@index([workspaceId, assigneeId, status])
  @@index([workspaceId, contactId])
  @@index([workspaceId, lastMessageAt])
}

model Message {
  id            String   @id @default(cuid())
  workspaceId   String
  conversationId String
  integrationId String?
  senderId      String?
  externalId    String?
  direction     Direction
  senderType    SenderType @default(CONTACT)
  type          MessageType @default(TEXT)
  body          String?
  attachments   Json     @default("[]") // [{ url, mimeType, name, size }]
  metadata      Json     @default("{}") // payload crudo reducido del proveedor
  status        MessageStatus @default(QUEUED)
  error         String?
  isInternal    Boolean  @default(false) // nota interna: nunca se envía al canal
  replyToId     String?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  workspace   Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  conversation Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  integration ChannelIntegration? @relation(fields: [integrationId], references: [id], onDelete: SetNull)
  sender      User?     @relation("MessageSender", fields: [senderId], references: [id], onDelete: SetNull)
  replyTo     Message?  @relation("MessageReply", fields: [replyToId], references: [id], onDelete: SetNull)
  replies     Message[] @relation("MessageReply")
  suggestions AiSuggestion[]

  @@unique([integrationId, externalId])
  @@index([conversationId, createdAt])
  @@index([workspaceId, status])
  @@index([workspaceId, createdAt])
}

// ---------- Help center ----------

model Collection {
  id          String   @id @default(cuid())
  workspaceId String
  name        String
  slug        String
  description String?
  parentId    String?
  position    Int      @default(0)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  workspace Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  parent    Collection? @relation("CollectionTree", fields: [parentId], references: [id], onDelete: SetNull)
  children  Collection[] @relation("CollectionTree")
  articles  Article[]

  @@unique([workspaceId, slug])
  @@index([workspaceId, position])
}

model Article {
  id          String   @id @default(cuid())
  workspaceId String
  collectionId String?
  authorId    String?
  title       String
  slug        String
  body        String              // Markdown
  excerpt     String?
  locale      String   @default("es")
  status      ArticleStatus @default(DRAFT)
  views       Int      @default(0)
  publishedAt DateTime?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  workspace   Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  collection  Collection? @relation(fields: [collectionId], references: [id], onDelete: SetNull)
  author      User?     @relation(fields: [authorId], references: [id], onDelete: SetNull)
  chunks      KnowledgeChunk[]

  @@unique([workspaceId, locale, slug])
  @@index([workspaceId, status])
  @@index([collectionId])
}

// ---------- IA desacoplada ----------

model AiSetting {
  id          String   @id @default(cuid())
  workspaceId String   @unique
  enabled     Boolean  @default(false)
  provider    String   @default("openai")   // openai | anthropic | ollama | custom
  model       String   @default("gpt-4o-mini")
  embeddingModel String?
  features    Json     @default("{}")       // { suggestions, summary, classification, rag }
  updatedAt   DateTime @updatedAt

  workspace Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
}

model AiSuggestion {
  id          String   @id @default(cuid())
  workspaceId String
  conversationId String
  messageId   String?
  kind        AiKind
  content     String
  model       String?
  promptVersion String @default("v1")
  status      AiStatus @default(PENDING)
  error       String?
  createdAt   DateTime @default(now())

  workspace    Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  conversation Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  message      Message?  @relation(fields: [messageId], references: [id], onDelete: SetNull)

  @@index([workspaceId, conversationId])
  @@index([status])
}

model KnowledgeChunk {
  id          String   @id @default(cuid())
  workspaceId String
  articleId   String
  chunkIndex  Int
  content     String
  embedding   Json                // number[] en SQLite; vector(n) en Postgres/pgvector
  dims        Int
  checksum    String?             // para reindexar solo cuando cambia el artículo
  createdAt   DateTime @default(now())

  workspace Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  article   Article   @relation(fields: [articleId], references: [id], onDelete: Cascade)

  @@unique([articleId, chunkIndex])
  @@index([workspaceId, articleId])
}

// ---------- Infraestructura: jobs, eventos y métricas ----------

model Job {
  id          String   @id @default(cuid())
  workspaceId String?
  kind        JobKind
  payload     Json
  status      JobStatus @default(PENDING)
  attempts    Int      @default(0)
  maxAttempts Int      @default(5)
  runAt       DateTime @default(now())
  lockedAt    DateTime?
  lockedBy    String?
  idempotencyKey String?
  lastError   String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  workspace Workspace? @relation(fields: [workspaceId], references: [id], onDelete: Cascade)

  @@unique([workspaceId, idempotencyKey])
  @@index([status, runAt])
  @@index([kind, status])
}

model OutboxEvent {
  id          String   @id @default(cuid())
  workspaceId String
  type        String              // message.created | conversation.updated | ...
  payload     Json
  createdAt   DateTime @default(now())
  publishedAt DateTime?

  workspace Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)

  @@index([workspaceId, createdAt])
  @@index([publishedAt])
}

model DailyMetric {
  id                String   @id @default(cuid())
  workspaceId       String
  date              String              // YYYY-MM-DD en timezone del workspace
  conversationsCreated Int @default(0)
  messagesInbound   Int @default(0)
  messagesOutbound  Int @default(0)
  resolvedCount     Int @default(0)
  firstReplySecondsAvg Int @default(0)
  byChannel         Json @default("{}")

  workspace Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)

  @@unique([workspaceId, date])
}

model AuditLog {
  id          String   @id @default(cuid())
  workspaceId String?
  actorId     String?
  action      String              // integration.credentials.updated | member.role.changed | ...
  targetType  String?
  targetId    String?
  metadata    Json @default("{}")
  createdAt   DateTime @default(now())

  workspace Workspace? @relation(fields: [workspaceId], references: [id], onDelete: SetNull)
  actor     User?     @relation(fields: [actorId], references: [id], onDelete: SetNull)

  @@index([workspaceId, createdAt])
}
```

**Notas de implementación del esquema**

- `Message.isInternal = true` representa notas internas: no se envían al canal y se ocultan en la vista pública del help center.
- `Conversation.status`: `OPEN` (sin agente/resuelta), `PENDING` (esperando respuesta del contacto), `RESOLVED` (respondida), `CLOSED` (archivada). El filtro de la bandeja por defecto es `status IN (OPEN, PENDING)`.
- `firstReplyAt` se calcula con la primera salida `direction=OUTBOUND AND isInternal=false`; alimenta el reporte de primera respuesta.
- Un contacto se resuelve por `ContactIdentifier(workspaceId, channel, externalId)`; si no existe, se crea en la transacción del webhook. Email se normaliza a minúsculas antes de buscar.
- Un `Deal` puede originarse en una conversación; no hay FK directa, se enlaza vía `Task.conversationId` o `Activity` para mantener el CRM desacoplado. Si se quiere trazabilidad directa, añadir `conversationId String?` a `Deal` (decisión pendiente del implementador, documentar si se hace).

---

## 3. Estructura de carpetas del proyecto

```
Top Learning/
├─ app/
│  ├─ layout.tsx                       # html/body, providers, Tailwind, Toaster
│  ├─ globals.css
│  ├─ page.tsx                         # redirect → /inbox o /login
│  ├─ (auth)/
│  │  └─ login/page.tsx                # Credentials + registro invitado por admin
│  ├─ (dashboard)/
│  │  ├─ layout.tsx                    # sidebar + topbar + guard de sesión/role
│  │  ├─ inbox/page.tsx                # bandeja única: listado + panel de conversación
│  │  ├─ contacts/page.tsx
│  │  ├─ contacts/[id]/page.tsx
│  │  ├─ companies/page.tsx
│  │  ├─ companies/[id]/page.tsx
│  │  ├─ deals/page.tsx                # tablero kanban por PipelineStage
│  │  ├─ tasks/page.tsx
│  │  ├─ integrations/page.tsx         # tarjetas por canal + estado + webhook URL
│  │  ├─ integrations/[id]/page.tsx    # configuración de credenciales + test
│  │  ├─ help/page.tsx                 # admin del knowledge base
│  │  ├─ help/collections/[id]/page.tsx
│  │  ├─ help/articles/[id]/page.tsx   # editor Markdown
│  │  ├─ reports/page.tsx
│  │  ├─ search/page.tsx               # búsqueda global
│  │  └─ settings/
│  │     ├─ page.tsx                   # workspace, timezone, locale
│  │     ├─ members/page.tsx           # invitar, cambiar rol, desactivar
│  │     └─ ai/page.tsx                # activar módulo, provider, features
│  ├─ (public)/
│  │  └─ help/[slug]/page.tsx          # help center público (colecciones + artículos)
│  └─ api/                             # ver §4.2
├─ channels/
│  ├─ types.ts                         # ChannelAdapter y tipos compartidos (§5)
│  ├─ registry.ts                      # Map<Channel, ChannelAdapter> + getAdapter()
│  ├─ whatsapp/{adapter.ts,verify.ts,send.ts}
│  ├─ instagram/{adapter.ts,...}
│  ├─ messenger/{adapter.ts,...}
│  ├─ telegram/{adapter.ts,...}
│  ├─ email/{adapter.ts,mime.ts,...}
│  ├─ sms/{adapter.ts,...}
│  ├─ line/{adapter.ts,...}
│  └─ voice/{adapter.ts,transcription.ts,...}
├─ components/
│  ├─ ui/                              # botones, inputs, tabla, modal, badge (Tailwind)
│  ├─ layout/{sidebar.tsx,topbar.tsx}
│  ├─ inbox/{inbox-list.tsx,filters-bar.tsx,conversation-panel.tsx,composer.tsx,message-bubble.tsx,tags-menu.tsx}
│  ├─ crm/{contact-form.tsx,company-form.tsx,pipeline-board.tsx,deal-card.tsx,task-list.tsx}
│  ├─ integrations/{channel-card.tsx,setup-form.tsx,webhook-copy.tsx,status-badge.tsx}
│  ├─ ai/{suggestion-card.tsx,summary-panel.tsx,classification-badges.tsx}
│  ├─ help/{article-editor.tsx,collection-tree.tsx}
│  └─ reports/{metric-cards.tsx,channel-chart.tsx}
├─ services/                           # lógica de negocio, independiente de React y de canales
│  ├─ conversations.ts, messages.ts, contacts.ts, companies.ts, deals.ts,
│  │  tasks.ts, tags.ts, integrations.ts, help.ts, reports.ts, audit.ts
├─ lib/
│  ├─ db.ts                            # PrismaClient singleton (globalThis en dev)
│  ├─ auth.ts                          # Auth.js config, getSession(), getActiveWorkspace()
│  ├─ rbac.ts                          # assertRole(min), assertWorkspace(id)
│  ├─ constants.ts                     # enums en runtime, labels, colores
│  ├─ validation/                      # esquemas Zod por dominio
│  ├─ security/
│  │  ├─ crypto.ts                     # encryptCredentials/decryptCredentials (AES-256-GCM)
│  │  ├─ webhook.ts                    # verify HMAC helpers + replay protection
│  │  └─ rate-limit.ts
│  ├─ realtime/{bus.ts,local-bus.ts,event-types.ts,publisher.ts}
│  ├─ jobs/{enqueue.ts,claim.ts,handlers/,worker.ts}
│  ├─ ai/{provider.ts,openai.ts,anthropic.ts,ollama.ts,prompts.ts,rag.ts,embeddings.ts}
│  ├─ search/index.ts                  # búsqueda full-text simple (JS / LIKE)
│  └─ utils/{dates.ts,money.ts,text.ts}
├─ hooks/{use-conversations.ts,use-stream.ts,use-debounce.ts}
├─ types/{index.ts,api.ts}
├─ prisma/
│  ├─ schema.prisma
│  ├─ seed.ts                          # workspace demo, admin, pipeline, tags, 2 canales
│  └─ migrations/
├─ scripts/{db-provider.ts,check-env.ts,smoke-webhook.ts}
├─ tests/{unit/,integration/,e2e/}
├─ docs/ARCHITECTURE.md
├─ .env.example
├─ vercel.json                        # crons
├─ next.config.ts
├─ tailwind.config.ts
├─ tsconfig.json                       # alias "@/*": ["./*"]
└─ package.json
```

**Reglas de dependencia (respetar para no acoplar):**

`app/` → `components/` + `services/` + `lib/` · `services/` → `lib/` + `channels/types.ts` (nunca a `channels/<canal>/*`) · `channels/<canal>/*` → `channels/types.ts` + SDK del proveedor + `lib/security` · `lib/ai/*` → solo `lib/` y Prisma; **nunca** importado por `channels/`. El único punto que conecta webhook → adapter → core es `app/api/webhooks/[channel]/route.ts`.

---

## 4. Rutas de la app y rutas API

### 4.1 Páginas (App Router)

| Ruta | Propósito | Acceso |
|---|---|---|
| `/login` | Inicio de sesión (Credentials) | público |
| `/` | Redirige a `/inbox` o `/login` | — |
| `/inbox` | **Bandeja única**: filtros por canal, estado, agente, etiqueta, búsqueda; panel de conversación y composer | ADMIN, AGENT |
| `/contacts`, `/contacts/[id]` | Lista / detalle con timeline (`Activity`), conversaciones y negocios | ADMIN, AGENT |
| `/companies`, `/companies/[id]` | Lista / detalle de empresas y contactos asociados | ADMIN, AGENT |
| `/deals` | Pipeline kanban (arrastrar entre `PipelineStage`) | ADMIN, AGENT |
| `/tasks` | Tareas propias y del workspace, filtro por vencimiento | ADMIN, AGENT |
| `/integrations` | Tarjetas de los 8 canales con estado, última sincronización y **URL de webhook copiable** | ADMIN |
| `/integrations/[id]` | Formulario de credenciales, permisos requeridos, botón "Probar conexión", ver webhook | ADMIN |
| `/help`, `/help/collections/[id]`, `/help/articles/[id]` | Administración de colecciones y artículos Markdown | ADMIN, AGENT (editar: ADMIN) |
| `/help/[slug]` *(público)* | Help center renderizado por idioma/slug | público |
| `/reports` | Volumen por canal, primera respuesta, resolución, pipeline, tareas | ADMIN |
| `/search` | Búsqueda global (contactos, conversaciones, artículos) | ADMIN, AGENT |
| `/settings`, `/settings/members`, `/settings/ai` | Workspace, miembros/roles, configuración IA | ADMIN |

### 4.2 Route Handlers (`app/api/`)

| Ruta | Métodos | Descripción | Auth |
|---|---|---|---|
| `/api/auth/[...nextauth]` | GET, POST | Auth.js (login, logout, session) | público/cssrf |
| `/api/webhooks/[channel]` | GET, POST | GET = challenge de verificación (Meta); POST = normalizar y persistir. Path: `/api/webhooks/whatsapp?token=<webhookToken>` o `/api/webhooks/[channel]/[integrationId]` | firma del proveedor |
| `/api/channels` | GET, POST | Listar integraciones / crear una nueva | ADMIN |
| `/api/channels/[id]` | GET, PATCH, DELETE | Ver, actualizar credenciales/config, desconectar | ADMIN |
| `/api/channels/[id]/test` | POST | `healthCheck()` del adapter; actualiza `status`, `lastError` | ADMIN |
| `/api/channels/[id]/setup` | GET | `getSetupInfo()`: webhook URL, scopes, instrucciones | ADMIN |
| `/api/conversations` | GET | Lista filtrada: `channel,status,assigneeId,tagId,unread,search,cursor,limit` | sesión + workspace |
| `/api/conversations/[id]` | GET, PATCH | Detalle; PATCH = estado, prioridad, asignación (via service) | sesión + workspace |
| `/api/conversations/[id]/messages` | GET, POST | Historial paginado / enviar mensaje o nota interna | sesión + workspace |
| `/api/conversations/[id]/tags` | POST, DELETE | Añadir/quitar etiqueta | AGENT+ |
| `/api/conversations/[id]/read` | POST | Marca leída y reinicia `unreadCount` | AGENT+ |
| `/api/messages/[id]` | PATCH, DELETE | Corregir estado/eliminar mensaje local (no en el canal) | ADMIN |
| `/api/contacts` | GET, POST | Lista / alta manual | sesión |
| `/api/contacts/[id]` | GET, PATCH, DELETE | Detalle, edición, borrado con confirmación | sesión / ADMIN |
| `/api/companies`, `/api/companies/[id]` | GET, POST / GET, PATCH, DELETE | CRUD empresas | sesión / ADMIN |
| `/api/pipelines` | GET, POST | Pipelines + stages | sesión / ADMIN |
| `/api/pipelines/[id]/stages` | POST, PATCH, DELETE | Reordenar stages (`position`) | ADMIN |
| `/api/deals`, `/api/deals/[id]` | GET, POST / GET, PATCH, DELETE | Negocios; PATCH de `stageId` mueve en kanban | sesión / ADMIN |
| `/api/tasks`, `/api/tasks/[id]` | GET, POST / GET, PATCH, DELETE | Tareas; PATCH `status=DONE` pone `completedAt` | sesión |
| `/api/tags` | GET, POST, DELETE | Catálogo de etiquetas | sesión / ADMIN |
| `/api/activities` | GET, POST | Timeline de contacto/empresa/deal | sesión |
| `/api/articles`, `/api/articles/[id]` | GET, POST / GET, PATCH, DELETE | CRUD artículos; PATCH `status=PUBLISHED` fija `publishedAt` | sesión / ADMIN |
| `/api/collections`, `/api/collections/[id]` | GET, POST / PATCH, DELETE | Árbol de colecciones | sesión / ADMIN |
| `/api/ai/suggestions` | POST | Encola generación de sugerencia (no llama al proveedor en la request) | sesión |
| `/api/ai/suggestions/[id]` | PATCH | Aceptar/descartar (registra auditoría) | sesión |
| `/api/ai/search` | POST | RAG: `query` → chunks relevantes + respuesta sugerida | sesión |
| `/api/reports/overview` | GET | Agregaciones por rango de fechas y canal | ADMIN |
| `/api/reports/export` | GET | CSV de conversaciones/negocios | ADMIN |
| `/api/search` | GET | Búsqueda global | sesión |
| `/api/stream` | GET | SSE: eventos del workspace | sesión |
| `/api/uploads` | POST | Subir adjunto a Blob/storage local y devolver URL firmada | sesión |
| `/api/users`, `/api/memberships/[id]` | GET, POST / PATCH, DELETE | Alta/invitación, cambio de rol | ADMIN |
| `/api/jobs/process` | POST | Worker: reclama y ejecuta jobs (llamado por cron/cola) | `CRON_SECRET` / queue secret |
| `/api/cron/daily-metrics` | GET/POST | Consolidar `DailyMetric` del día anterior | `CRON_SECRET` |
| `/api/cron/sync` | GET/POST | Health check de integraciones y sincronizaciones periódicas | `CRON_SECRET` |
| `/api/health` | GET | Liveness + comprobación DB (sin secretos) | público |

**Convenciones API:** respuestas JSON `{ data }` o `{ error: { code, message } }`; paginación por cursor (`?cursor=<id>&limit=50`, default 50, máx 100); validación de entrada con Zod en cada handler; todo handler obtiene `workspaceId` de la sesión, **nunca** del body (excepto admins explícitamente autorizados).

---

## 5. Contrato de adapters de canal

Archivo: `channels/types.ts`. Es el único contrato que el core conoce.

```ts
import type { Channel } from '@prisma/client'

// Vista desencriptada y sin secretos de logging que se pasa al adapter.
export interface IntegrationSnapshot {
  id: string
  workspaceId: string
  channel: Channel
  name: string
  identifier: string                 // phoneId / pageId / botUsername / email / fromNumber
  credentials: Record<string, string> // desencriptado en memoria; NUNCA loguear
  config: Record<string, unknown>
}

export interface InboundEnvelope {
  workspaceId: string
  integrationId: string
  channel: Channel
  rawBody: string                     // bytes exactos del body: indispensable para HMAC
  headers: Record<string, string | string[] | undefined>
  query: Record<string, string | string[] | undefined>
}

export interface NormalizedAttachment {
  url: string
  mimeType: string
  name?: string
  size?: number
}

export interface NormalizedInbound {
  externalMessageId: string            // clave de idempotencia
  externalConversationId: string       // thread/chat_id
  externalSenderId: string             // para responder
  senderName?: string
  direction: 'INBOUND'
  text?: string
  attachments?: NormalizedAttachment[]
  sentAt?: Date
  raw?: Record<string, unknown>        // subconjunto acotado del payload original
}

export interface OutboundMessage {
  to: string                           // externalSenderId o externalConversationId
  text?: string
  attachments?: NormalizedAttachment[]
  template?: { name: string; language: string; variables: Record<string, string> }
  replyToExternalId?: string
  metadata?: Record<string, unknown>
}

export interface SendResult {
  externalMessageId: string
  sentAt: Date
  status: 'SENT' | 'QUEUED'
  raw?: unknown
}

export interface VerificationResult {
  ok: boolean
  reason?: string
  integrationId?: string               // si la firma permite resolver la integración
}

export interface SetupField {
  key: string
  label: string
  type: 'text' | 'password' | 'select'
  required: boolean
  help?: string
}

export interface SetupInfo {
  channel: Channel
  webhookUrl: string                   // `${APP_URL}/api/webhooks/${channel.toLowerCase()}?token=...`
  verificationToken?: string           // verify token / secret provisto por nosotros
  requiredScopes?: string[]
  fields: SetupField[]
  instructions: { step: string; detail: string }[]
  docsUrl: string
  testable: boolean
}

export interface HealthResult {
  ok: boolean
  detail?: string
  checkedAt: Date
}

export interface ChannelAdapter {
  readonly channel: Channel

  /** Convierte 1..N payloads del proveedor a mensajes canónicos. Función pura: no escribe en DB. */
  normalizeInbound(
    envelope: InboundEnvelope,
    integration: IntegrationSnapshot,
  ): Promise<NormalizedInbound[]> | NormalizedInbound[]

  /** Envía un mensaje al proveedor. Debe ser idempotente si el proveedor lo permite. */
  sendMessage(
    message: OutboundMessage,
    integration: IntegrationSnapshot,
  ): Promise<SendResult>

  /** Valida firma/token ANTES de parsear y confiar en el body. */
  verifyWebhook(
    envelope: InboundEnvelope,
    integration: IntegrationSnapshot,
  ): Promise<VerificationResult> | VerificationResult

  /** Datos para la UI de "Integraciones de canales": URL a copiar, campos, scopes. */
  getSetupInfo(ctx: {
    appUrl: string
    integration?: IntegrationSnapshot
  }): SetupInfo

  /** Opcionales, con fallback en el registry si no existen. */
  healthCheck?(integration: IntegrationSnapshot): Promise<HealthResult>
  markAsRead?(externalMessageId: string, integration: IntegrationSnapshot): Promise<void>
  fetchAttachment?(url: string, integration: IntegrationSnapshot): Promise<Buffer>
}

export function getAdapter(channel: Channel): ChannelAdapter // channels/registry.ts
```

### 5.1 Flujo obligatorio del webhook (idéntico para los 8 canales)

1. Resolver `integration` por `?token=<webhookToken>` (o por `[channel]/[integrationId]` en rutas donde el proveedor no permite query). Si no existe → `404`.
2. Leer `await request.text()` (body crudo), **antes** de `JSON.parse`.
3. `adapter.verifyWebhook(envelope, snapshot)`; si `ok === false` → `401` y `AuditLog`.
4. Protección anti-replay: cabecera de timestamp (`X-Hub-Signature-256` + fecha, `Twilio`, `LINE`) con ventana de ±5 min; guardar hash del payload en caché (Redis/DB) 10 min y rechazar duplicados.
5. `adapter.normalizeInbound(...)` → array de mensajes.
6. Transacción: por cada mensaje, `upsert` de `Contact` + `ContactIdentifier`, `upsert` de `Conversation` por `(integrationId, externalId)`, `create` de `Message` con `externalId`; si el mensaje ya existe, no-op. Actualizar `lastMessageAt`, `unreadCount`, `lastSeenAt`.
7. Insertar `OutboxEvent(type='message.created')` y encolar jobs: `AI_SUGGESTION` (si `AiSetting.enabled` y feature `suggestions`), `FETCH_ATTACHMENT` si hay adjuntos.
8. responder `200` en < 3 s (Meta exige respuesta rápida; cualquier trabajo pesado va a jobs).

### 5.2 Requisitos por canal (checklist del implementador)

| Canal | `identifier` | Verificación | Envío | Particularidades |
|---|---|---|---|---|
| WhatsApp Cloud | Phone Number ID (+ WABA ID en `config`) | `X-Hub-Signature-256` HMAC-SHA256 con App Secret; GET challenge con verify token | Graph API `/{phoneId}/messages` | Ventana de 24 h para mensajes libres; fuera de ella usar `template`. Status callback actualiza `Message.status`. |
| Instagram | Instagram Account ID + Page ID | `X-Hub-Signature-256` (Meta) | Send API via Page ID | Scopes `instagram_manage_messages`, `pages_messaging`, `pages_read_engagement`. |
| Messenger | Page ID | `X-Hub-Signature-256` (Meta) | Send API `/me/messages` con Page Access Token | Scope `pages_messaging`; `messaging_type=RESPONSE` dentro de 24 h. |
| Telegram | Bot `@username` / bot id | Header `X-Telegram-Bot-Api-Secret-Token` | `sendMessage` / `sendPhoto` / `sendDocument` | Registrar `setWebhook` al guardar la integración; `chat.id` = `externalConversationId`. |
| Email | Dirección del buzón | Firma HMAC del proveedor (Resend/Postmark) **o** polling IMAP IDLE si no hay webhook | API del proveedor (o SMTP) | Parsear MIME, sanitizar HTML a texto, `Message-ID`/`In-Reply-To` para hilos, rechazar auto-responders (`Auto-Submitted`). |
| SMS | Número `from` (E.164) | `X-Twilio-Signature` (HMAC-SHA1 sobre URL + params) | Provider Messages API | Normalizar a E.164; callbacks `delivered/failed` → `Message.status`. |
| LINE | Channel ID | `X-Line-Signature` = Base64 HMAC-SHA256 con Channel Secret | Reply API (reply token) o Push API | Obtener `displayName` vía Profile API; expiración del reply token (~30 s) → si expira, usar Push. |
| Voice | Número/Account SID | Firma del proveedor (Twilio/Exotel) | Llamada + TTS / grabación | `Activity(type=CALL)`; transcripción (provider o `AiProvider`) → `Message.text`; `recordingUrl` como adjunto. |

**Registry** (`channels/registry.ts`): `Record<Channel, ChannelAdapter>` con importación estática de los 8 adapters. Añadir un canal = crear la carpeta + una línea en el registro + un enum + una tarjeta en `/integrations`. No se permiten imports dinámicos de providers de IA desde los adapters.

---

## 6. Tiempo real y trabajos en background (compatible con Vercel)

### 6.1 Tiempo real

- **Endpoint SSE** `GET /api/stream`: `runtime = 'nodejs'`, `ReadableStream` con `enqueue()` de eventos `event: message.created|conversation.updated|notification` + `data: JSON`, `id: OutboxEvent.id` para reanudar (`Last-Event-ID`). Heartbeat `: ping` cada 20 s para evitar timeouts de proxies. Cierra stream al abortar la request (`request.signal`).
- **Bus de eventos** detrás de `RealtimeBus` (`lib/realtime/bus.ts`):
  - `LocalEventBus`: `EventEmitter` en memoria para `next dev` (una sola instancia).
  - `RedisEventBus`: Upstash Redis pub/sub cuando `UPSTASH_REDIS_REST_URL` está configurado (necesario en Vercel multi-instancia).
  - El productor es `publishEvent()` en `services/*`, que **siempre** inserta `OutboxEvent` en la misma transacción del cambio (outbox pattern) y después hace `bus.publish`. Si el bus falla, el evento queda en DB y se publica en el siguiente poll.
- **Fallback de polling**: el cliente usa `EventSource`; si `onerror` persiste > 10 s (o `NEXT_PUBLIC_REALTIME_MODE=polling`), SWR/React Query hace `refetchInterval` de 5 s en `/api/conversations` y marca `OutboxEvent.publishedAt` vía `GET /api/stream?since=<iso>` cabecera `X-Poll-Since`. Garantiza consistencia eventual sin memoria compartida.
- **Por qué no WebSockets propios**: Vercel Functions son efímeras y el upgrade HTTP no es soportado de forma nativa; requeriría servidor propio o proveedor (Ably/Pusher) — se deja como evolución opcional con `REALTIME_PROVIDER=ably|pusher`.

### 6.2 Trabajos en background

- **Fuente de verdad**: tabla `Job` con `status`, `runAt`, `attempts`, `lockedAt`, `idempotencyKey`. Todo efecto secundario (enviar mensaje, llamar IA, indexar artículo, sincronizar canal, reintentar webhook) se encola ahí.
- **Claim**: transacción que selecciona `PENDING` con `runAt <= now()`, marca `PROCESSING`, `lockedAt=now()`, `lockedBy=<instanceId>`; lease de 5 min. En Postgres usar `FOR UPDATE SKIP LOCKED`; en SQLite (un solo worker en dev) se usa transacción serializada + `lockedAt` expire. Si el lease expira, el job vuelve a `PENDING`.
- **Ejecución**: `POST /api/jobs/process`, protegido por `CRON_SECRET` o firma de la cola. Procesa máximo N jobs por invocación (20 por defecto) para no exceder el tiempo de función. Éxito → `SUCCEEDED`; error → `attempts++` y `runAt = now() + 2^attempts * 30s` (backoff exponencial); tras `maxAttempts` → `DEAD` + `AuditLog` + alerta.
- **Disparadores**:
  - Vercel Cron (`vercel.json`): `*/1 * * * *` → `/api/jobs/process`; `5 0 * * *` → `/api/cron/daily-metrics`; `*/15 * * * *` → `/api/cron/sync`.
  - **Cola externa** (recomendada para producción): Upstash QStash, Inngest o Trigger.dev. `enqueue()` inserta el `Job` y además publica un mensaje en la cola con `idempotencyKey` como dedupe. La cola llama a `/api/jobs/process`. Ventaja: reintentos y observabilidad del proveedor sin depender solo del cron de Vercel (plan Hobby tiene 2 crons/día).
  - En local: `npm run worker` (script Node que hace loop con `setInterval` llamando al mismo handler `lib/jobs/worker.ts`).
- **Idempotencia**: `idempotencyKey` única por workspace (p. ej. `send:{messageId}`, `ai:{conversationId}:{lastMessageId}:{kind}`, `index:{articleId}:{checksum}`). El handler verifica antes de ejecutar efectos externos.
- **Límites Vercel**: `maxDuration` configurado (60 s en Pro), body de request 4.5 MB en Functions (por eso los adjuntos van a Blob storage y solo se guarda URL). Nada de estado en memoria entre invocaciones.

### 6.3 Resumen del flujo extremo a extremo

`Proveedor → /api/webhooks/[channel] (verificar + normalizar + persistir + outbox + encolar) → 200 rápido → SSE/poll al agente → agente responde → /api/conversations/[id]/messages → Job SEND_MESSAGE → adapter.sendMessage → status callback → Message.status → OutboxEvent → UI`.

---

## 7. Fases de implementación y criterios de "terminado"

| Fase | Alcance | **Terminado cuando…** |
|---|---|---|
| **F0 — Cimientos** | Scaffold Next.js 15 + TS + Tailwind, `tsconfig` alias, Prisma + SQLite + `seed.ts`, Auth.js Credentials + JWT, `Workspace`/`Membership`, layout dashboard, `lib/db.ts`, `rbac.ts`, Zod, `.env.example`, `scripts/check-env.ts` | `npm install && npm run db:push && npm run db:seed && npm run dev` levanta la app; login con el admin semilla; `/inbox` vacío pero protegido; `npm run typecheck && npm run lint` limpios; README con los pasos. |
| **F1 — Inbox unificado (1 canal)** | Modelos `Contact`, `ContactIdentifier`, `Conversation`, `Message`, `Tag`; adapter de **Telegram o Email** (elegir el más simple); webhook con firma + dedupe; bandeja con filtros canal/estado/agente/etiqueta; composer; nota interna; marcar leído | Un mensaje real del canal aparece en `/inbox` con contacto autogenerado; responder desde la UI llega al proveedor; reenviar el mismo webhook **no** duplica mensajes; los 4 filtros funcionan y se combinan; hay test unitario de `verifyWebhook` y de dedupe. |
| **F2 — Integraciones (8 canales)** | UI `/integrations` y `/integrations/[id]`; cifrado AES-256-GCM de credenciales; `getSetupInfo()` con URL de webhook copiable; botón "Probar conexión"; estado `CONNECTED/ERROR/EXPIRED`; adapters WhatsApp, Instagram, Messenger, Telegram, Email, SMS, LINE, Voice | Los 8 adapters implementan las 4 funciones obligatorias y pasan tests con fixtures; cada tarjeta muestra estado real; la URL de webhook se copia con un clic; `healthCheck` actualiza `status`/`lastError`; rotar credenciales no rompe conversaciones existentes; `AuditLog` registra cambios de credenciales. |
| **F3 — CRM** | `Company`, `Pipeline`, `PipelineStage`, `Deal`, `Task`, `Activity`;Contactos/empresas con timeline; kanban de negocios; tareas con vencimiento; etiquetas en contactos | Alta/edición de contacto y empresa; un mensaje entrante crea actividad en el timeline; mover un deal entre stages persiste `position` y actualiza la UI; crear tarea desde una conversación; filtro "tareas vencidas" devuelve correcto; borrado con confirmación y `SetNull` en relaciones. |
| **F4 — Tiempo real y background** | `OutboxEvent`, `Job`, worker, cola externa, Vercel Cron, SSE + fallback polling | Mensaje nuevo aparece en < 2 s en otra pestaña vía SSE; con `REALTIME_MODE=polling` aparece en < 6 s; job con error reintenta con backoff y termina en `DEAD` tras 5 intentos; reiniciar el worker no pierde jobs; cron consolidó `DailyMetric` del día anterior. |
| **F5 — Help center + RAG** | `Collection`, `Article`, editor Markdown, sitio público `/help/[slug]`, `KnowledgeChunk`, chunking + embeddings, búsqueda | Artículo publicado aparece en el help center público con slug único y locale; editar y publicar actualiza `publishedAt`; `INDEX_ARTICLE` genera chunks con checksum; cambiar el artículo reindexa solo lo cambiado; `/api/ai/search?` devuelve los 3–5 chunks más relevantes (con IA desactivada, fallback por palabras clave). |
| **F6 — IA desacoplada** | `AiSetting`, `AiProvider` interfaz, proveedores OpenAI/Anthropic/Ollama, `AiSuggestion`; sugerencia de respuesta, resumen, clasificación (intención + idioma + sentimiento), etiquetas sugeridas; aceptar/descartar | Con `enabled=false` **no** hay ninguna llamada a proveedor (verificado con mock); con `enabled=true` se generan sugerencias en job y aparecen en el panel; aceptar una sugerencia inserta el texto en el composer y registra auditoría; cambiar `AI_PROVIDER` no requiere cambios en `services/`; coste por conversación visible en logs. |
| **F7 — Reportes, multiusuario y endurecimiento** | `/reports`, `DailyMetric`, export CSV, `/settings/members`, roles, rate limit, validación de firmas anti-replay, `AuditLog`, observabilidad | Reporte por canal/agente/fecha coincide con query manual sobre DB; CSV exportable; invitar agente y cambiar rol funciona y el agente **no** ve `/integrations` ni `/settings` (401/403 en API también); replay de un webhook firmado es rechazado; secrets ausentes en logs; `SENTRY_DSN` captura errores. |
| **F8 — Producción** | `schema.postgres.prisma`, migraciones, Neon, `vercel.json`, `vercel build`, smoke test | Deploy en Vercel con `DATABASE_URL` de Neon (pooler) y `DIRECT_URL` para migraciones; `prisma migrate deploy` aplica todas las migraciones desde cero; health check 200; webhook real de un canal funciona en producción; runbook de rollback documentado; SQLite **no** se usa en producción. |

**Puertas de calidad transversales (todas las fases):** `npm run typecheck`, `npm run lint`, `npm test` en CI local; cobertura mínima de adapters y servicios críticos; cada nueva ruta API con validación Zod y control de workspace; sin `any` en código nuevo.

---

## 8. Variables de entorno

Copiar `.env.example` → `.env.local` (Nunca commitear valores reales). Las credenciales de **cada cuenta** se guardan cifradas en `ChannelIntegration.credentials`; las variables de abajo son defaults de bootstrap, secrets de plataforma o modo fallback.

### 8.1 Base y aplicación

| Variable | Ejemplo | Uso |
|---|---|---|
| `DATABASE_URL` | `file:./dev.db` (local) / `postgresql://user:pass@host/neondb?sslmode=require` (Neon pooler) | Prisma |
| `DIRECT_URL` | `postgresql://user:pass@host/neondb?sslmode=require` | Solo Postgres: migraciones sin pooler |
| `DATABASE_PROVIDER` | `sqlite` \| `postgresql` | `scripts/db-provider.ts` elige esquema |
| `AUTH_SECRET` | `openssl rand -base64 32` | Firma JWT de Auth.js |
| `AUTH_URL` / `NEXTAUTH_URL` | `http://localhost:3000` | Auth.js |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | Construir `webhookUrl` en `getSetupInfo()` |
| `NODE_ENV` | `development` \| `production` | — |

### 8.2 Seguridad e infraestructura

| Variable | Uso |
|---|---|
| `ENCRYPTION_KEY` | Base64 de 32 bytes para AES-256-GCM de credenciales. Rotar requiere re-cifrar con versión `v` en el payload. |
| `CRON_SECRET` | Bearer token para `/api/cron/*` y `/api/jobs/process` |
| `WEBHOOK_REPLAY_TTL_SECONDS` | Default `600` |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS` | Default `100` / `60000` |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Pub/sub multi-instancia y caché anti-replay (opcional en local) |
| `QSTASH_TOKEN` / `QSTASH_CURRENT_SIGNING_KEY` / `QSTASH_NEXT_SIGNING_KEY` | Cola externa (opcional pero recomendada en producción) |
| `INNGEST_EVENT_KEY` / `INNGEST_SIGNING_KEY` | Alternativa a QStash |
| `REALTIME_PROVIDER` | `local` \| `redis` \| `ably` \| `pusher`; default `local` |
| `NEXT_PUBLIC_REALTIME_MODE` | `sse` \| `polling`; default `sse` |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob u otro storage para adjuntos |
| `LOG_LEVEL` | `info` / `debug` |
| `SENTRY_DSN` | Observabilidad (opcional) |

### 8.3 IA (módulo opcional)

| Variable | Uso |
|---|---|
| `AI_ENABLED` | `false` por defecto (producto funciona sin IA) |
| `AI_PROVIDER` | `openai` \| `anthropic` \| `ollama` \| `custom` |
| `AI_MODEL` | p. ej. `gpt-4o-mini` |
| `AI_EMBEDDING_MODEL` | p. ej. `text-embedding-3-small` |
| `AI_MAX_TOKENS` / `AI_TEMPERATURE` | Límites y coste |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | Credenciales del proveedor |
| `OLLAMA_BASE_URL` / `OLLAMA_MODEL` | Proveedor local sin coste (desarrollo) |

### 8.4 Canales (bootstrap / fallbacks; en DB se guarda por integración)

| Variable | Uso |
|---|---|
| `META_APP_ID` / `META_APP_SECRET` / `WHATSAPP_VERIFY_TOKEN` / `WHATSAPP_ACCESS_TOKEN` | WhatsApp Cloud (App Secret para firma, verify token para el challenge y access token para Graph API) |
| `WHATSAPP_PHONE_NUMBER_ID` / `WHATSAPP_BUSINESS_ACCOUNT_ID` | Identificadores |
| `INSTAGRAM_ACCOUNT_ID` / `MESSENGER_PAGE_ID` / `META_PAGE_ACCESS_TOKEN` | Meta |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_WEBHOOK_SECRET` | Telegram |
| `EMAIL_PROVIDER` (`resend`\|`postmark`\|`imap`) / `EMAIL_API_KEY` / `EMAIL_FROM_ADDRESS` / `EMAIL_INBOX_ADDRESS` / `EMAIL_IMAP_*` | Email |
| `SMS_PROVIDER` / `SMS_ACCOUNT_SID` / `SMS_AUTH_TOKEN` / `SMS_FROM_NUMBER` | SMS |
| `LINE_CHANNEL_ID` / `LINE_CHANNEL_SECRET` / `LINE_CHANNEL_ACCESS_TOKEN` | LINE |
| `VOICE_PROVIDER` / `VOICE_ACCOUNT_SID` / `VOICE_AUTH_TOKEN` / `VOICE_FROM_NUMBER` | Voice |

---

## 9. Fuera de alcance (para evitar deriva)

- Bots con flujos visuales / chatbots automatizados complejos (solo respuestas sugeridas y clasificación).
- Multi-workspace con UI de "cambiar de organización" avanzada, facturación o planes (el campo `plan` existe para el futuro).
- Permisos granulares por recurso (solo roles).
- Analítica avanzada (cohortes, NPS, predicciones) y CRM con secuencias de email marketing.
- Migración desde Chatwoot u otros CRM: no se copia código ni esquema; se exportarían datos vía CSV si algún día se necesita.
