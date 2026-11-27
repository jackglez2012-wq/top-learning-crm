# Contrato de implementación — Conversa CRM

Fuente de verdad para los agentes que implementan módulos. **No editar archivos que no te pertenecen.** Ante cualquier duda, respeta este contrato.

## Stack y convenciones

- Next.js 15 App Router, TypeScript estricto (`strict: true`), Tailwind 3, Prisma + SQLite.
- Los "enums" de Prisma son `String`. Usa las constantes de `@/lib/constants` y valida con Zod. Valores en mayúsculas: `WHATSAPP`, `OPEN`, `INBOUND`, etc.
- **UI en español, código en inglés.** Diseño minimalista: fondo `bg-neutral-100`, tarjetas `bg-white`, texto `text-ink`, acento `text-accent` / `bg-accent` (naranja #F97316), bordes `border-neutral-200`, esquinas `rounded-lg`, sin gradientes ni sombras llamativas.
- Respuestas API siempre: éxito `{ data: ... }`, error `{ error: { code: string, message: string } }` usando `apiOk` / `apiError` de `@/lib/utils`.
- En Route Handlers de Next 15: `params` es `Promise<{ id: string }>` (hacer `const { id } = await params`). `cookies()` es async.
- Toda consulta a DB debe filtrar por `workspaceId` obtenido de la sesión (`getSession()`), nunca de un parámetro del body.
- Sin `any`. Usa `unknown` + Zod o tipos explícitos.
- Componentes cliente llevan `'use client'`; por defecto los archivos son Server Components.

## Shared libs (YA EXISTEN — importar, no modificar)

```ts
import { prisma } from '@/lib/db'                       // PrismaClient singleton
import { getSession, requireUser, requireAdmin } from '@/lib/auth'
// Session = { user: { id, name, email }, workspaceId: string, role: string, userId: string }
import { CHANNELS, CHANNEL_STATUSES, CONVERSATION_STATUSES, PRIORITIES,
         MESSAGE_DIRECTIONS, SENDER_TYPES, TASK_STATUSES, DEAL_STATUSES,
         ARTICLE_STATUSES, ROLES } from '@/lib/constants'
import { cn, apiOk, apiError, formatDate, formatMoney, initials } from '@/lib/utils'
import { withErrors, readJson } from '@/lib/api'        // wrapper de rutas + Zod
import { enqueueJob } from '@/lib/jobs/enqueue'         // cola durable (props: workspaceId, kind, payload, idempotencyKey?)
import { publishEvent } from '@/lib/realtime/publish'   // publica evento SSE (agente C lo crea)
```

### Forma de una ruta API

```ts
export const GET = withErrors(async (_req: Request) => {
  const session = await requireUser()
  const items = await prisma.contact.findMany({ where: { workspaceId: session.workspaceId } })
  return apiOk(items)
})
```

`withErrors` captura `ZodError` → 400 y errores genéricos → 500, y siempre devuelve el formato `{ error }`.

## Propiedad de archivos por agente

| Agente | Archivos que crea/edita (y SOLO esos) |
|---|---|
| **A — Diseño y layout** | `app/layout.tsx`, `app/globals.css`, `app/page.tsx`, `app/(dashboard)/layout.tsx`, `app/(auth)/login/page.tsx`, `components/ui/**`, `components/layout/**` |
| **B — Inbox** | `app/(dashboard)/inbox/**`, `components/inbox/**`, `app/api/conversations/**`, `hooks/**`, `services/conversations.ts`, `services/messages.ts` |
| **C — Canales e integraciones** | `channels/**`, `app/(dashboard)/integrations/**`, `app/api/channels/**`, `app/api/webhooks/**`, `app/api/stream/**`, `services/integrations.ts`, `lib/security/crypto.ts`, `lib/security/webhook.ts`, `lib/realtime/**`, `components/integrations/**` |
| **D — CRM** | `app/(dashboard)/contacts/**`, `app/(dashboard)/companies/**`, `app/(dashboard)/deals/**`, `app/(dashboard)/tasks/**`, `app/api/contacts/**`, `app/api/companies/**`, `app/api/pipelines/**`, `app/api/deals/**`, `app/api/tasks/**`, `app/api/tags/**`, `app/api/activities/**`, `components/crm/**`, `services/crm.ts` |
| **E — Help center, IA, reportes, ajustes** | `app/(dashboard)/help/**`, `app/(dashboard)/reports/**`, `app/(dashboard)/settings/**`, `app/(public)/help/**`, `app/api/articles/**`, `app/api/collections/**`, `app/api/ai/**`, `app/api/reports/**`, `app/api/users/**`, `components/help/**`, `components/ai/**`, `components/reports/**`, `services/help.ts`, `lib/ai/**` |

El agente principal (orquestador) posee: `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.js`, `prisma/schema.prisma`, `prisma/seed.ts`, `lib/db.ts`, `lib/auth.ts`, `lib/constants.ts`, `lib/utils.ts`, `lib/api.ts`, `scripts/**`, `docs/**`, `.env.example`, `vercel.json`, `README.md`.

## Componentes UI disponibles (agente A)

`@/components/ui`: `Button` (variant: `primary | secondary | ghost | danger`, size: `sm | md`), `Input`, `Textarea`, `Select`, `Card` (+ `CardHeader`, `CardTitle`, `CardContent`), `Badge` (tone: `neutral | orange | green | red | blue`), `Modal`, `EmptyState`, `PageHeader`, `StatusDot`, `Tabs`.

`@/components/layout`: `Sidebar`, `Topbar` (usados por el layout del dashboard; no hace falta importarlos en las páginas).

Si necesitas un componente UI nuevo, créalo **dentro de tu carpeta** (por ejemplo `components/inbox/...`) en lugar de modificar `components/ui/**`.

## Navegación esperada (sidebar)

`/inbox`, `/contacts`, `/companies`, `/deals`, `/tasks`, `/integrations`, `/help`, `/reports`, `/settings`, `/settings/ai`.

## Modelos Prisma relevantes

Ver `prisma/schema.prisma`. Campos clave:

- `ChannelIntegration`: `channel`, `identifier`, `status`, `webhookToken`, `credentials` (Json cifrado), `config`.
- `Conversation`: `integrationId`, `contactId`, `externalId`, `status`, `priority`, `assigneeId`, `unreadCount`, `lastMessageAt`.
- `Message`: `conversationId`, `direction` (`INBOUND`/`OUTBOUND`), `senderType` (`CONTACT`/`AGENT`/`BOT`/`SYSTEM`), `body`, `isInternal`, `status`, `externalId`.
- `Contact`: `name`, `email`, `phone`, `companyId`; `identifiers` (ContactIdentifier con `channel` + `externalId`).
- `Deal`: `pipelineId`, `stageId`, `amountCents`, `status`; `PipelineStage.position`.
- `Article`: `status` (`DRAFT`/`PUBLISHED`/`ARCHIVED`), `slug`, `locale`, `body` (Markdown simple).
- `AiSetting`: `enabled`, `provider`, `model`, `features` (Json).
- `Job`, `OutboxEvent`: infraestructura; no son competencia de los agentes salvo el agente C (realtime) para publicar eventos.

## Adapter de canal (agente C)

Interfaz exacta en `channels/types.ts` (la define el agente C):

```ts
export interface ChannelAdapter {
  readonly channel: string
  normalizeInbound(envelope: InboundEnvelope, integration: IntegrationSnapshot): Promise<NormalizedInbound[]> | NormalizedInbound[]
  sendMessage(message: OutboundMessage, integration: IntegrationSnapshot): Promise<SendResult>
  verifyWebhook(envelope: InboundEnvelope, integration: IntegrationSnapshot): Promise<VerificationResult> | VerificationResult
  getSetupInfo(ctx: { appUrl: string; integration?: IntegrationSnapshot }): SetupInfo
  healthCheck?(integration: IntegrationSnapshot): Promise<HealthResult>
}
```

`channels/registry.ts` exporta `getAdapter(channel: string): ChannelAdapter | undefined` y `ALL_CHANNELS`. El webhook único es `app/api/webhooks/[channel]/route.ts?token=<webhookToken>`.

**El motor conversacional es opcional**: los adapters pueden funcionar en modo "demo/sin credenciales" devolviendo `SENT` simulado y registrando el mensaje; la UI debe mostrar claramente el estado `DISCONNECTED` / `DEMO`. Nunca lanzar excepciones por falta de credenciales: devolver `HealthResult.ok=false` con detalle.

## Entregable de cada agente

Al terminar, cada agente debe reportar: archivos creados, si importó algo que no existe, y cualquier desviación del contrato. NO ejecutar `npm install` ni `npm run build` (lo hace el orquestador).
