# Contrato Fase 2 — CRM conversacional "Top Learning"

Fuente de verdad para los agentes que trabajan en paralelo. **No edites archivos fuera de tu propiedad.** Si algo no existe aún, créalo solo dentro de tus carpetas. Ante dudas, respeta este documento.

## Estado de la base

- Proyecto existente funcional: Next.js 15 App Router, React 19, TypeScript, Tailwind 3, Prisma 6 (SQLite local), JWT en cookie, Vitest, 8 adapters de canal, cola `Job`, SSE.
- **Punto de restauración:** tag `v0.1.0-baseline`.
- Schema ampliado YA aplicado (`prisma db push` ejecutado): `Team`, `TeamMember`, `ApiKey`, `WebhookSubscription`, `WebhookDelivery`, `AutomationRule`; `Conversation.mode` (AUTOMATIC/HUMAN) y `Conversation.teamId`; `Message.origin` (HUMAN/AGENT/AUTOMATION/API/BOT); `ChannelIntegration.teamId`.
- Cliente Prisma ya regenerado. Usa los nuevos campos.

## Constantes disponibles (`@/lib/constants`)

`CONVERSATION_MODES`, `MESSAGE_ORIGINS`, `TEAM_ROLES`, `AUTOMATION_ACTIONS`, `WEBHOOK_EVENTS`, `API_KEY_SCOPES`, `CHANNELS`, `STATUS_LABELS`, `PRIORITIES`, `CONVERSATION_STATUSES`, `JOB_KINDS`.

## Librerías compartidas (NO modificar)

```ts
import { prisma } from '@/lib/db'
import { getSession, requireUser, requireAdmin } from '@/lib/auth'
import { withErrors, readJson, HttpError } from '@/lib/api'
import { apiOk, apiError, cn, formatDate, formatMoney, initials, slugify, safeJson } from '@/lib/utils'
import { enqueueJob } from '@/lib/jobs/enqueue'
import { publishEvent } from '@/lib/realtime/publish'
import { requireApiKey, createApiKey, type ApiPrincipal } from '@/lib/api-auth'
import { signWebhookPayload, verifyWebhookSignature } from '@/lib/security/webhook'
import { encryptCredentials, decryptCredentials } from '@/lib/security/crypto'
import { getAdapter } from '@/channels/registry'
import type { ChannelAdapter, IntegrationSnapshot, NormalizedInbound } from '@/channels/types'
```

`withErrors` ya convierte `HttpError`, `ZodError` y errores de redirect de Next. Toda ruta API debe devolver `{ data }` o `{ error: { code, message } }`.

### Autenticación máquina-a-máquina

- Claves `cw_live_<prefijo>_<secreto>`; solo se guarda `keyHash` (SHA-256). `createApiKey()` devuelve el token en claro **una sola vez**.
- `requireApiKey(request, 'read'|'write'|'webhook')` devuelve `{ workspaceId, scopes, keyId, name }`.
- Variables: `N8N_WEBHOOK_SECRET` (secreto compartido para HMAC saliente/entrante), `NEXT_PUBLIC_APP_URL`.

## Contrato de eventos hacia n8n

```json
{
  "event": "message.created",
  "event_id": "<WebhookDelivery.eventId>",
  "workspace_id": "<workspaceId>",
  "contact_id": "<contactId>",
  "conversation_id": "<conversationId>",
  "message_id": "<messageId>",
  "channel": "TELEGRAM",
  "direction": "INBOUND",
  "automation_mode": "AUTOMATIC",
  "content": "Hola, quisiera una cotización",
  "created_at": "2026-12-03T21:00:00.000Z"
}
```

Cabeceras salientes: `Content-Type: application/json`, `X-Conversa-Event`, `X-Conversa-Delivery`, `X-Conversa-Signature: sha256=<HMAC del raw body con N8N_WEBHOOK_SECRET>`.

Endpoint de respuesta de n8n (`POST /api/n8n/respond`):

```json
{
  "event_id": "<mismo event_id recibido>",
  "conversation_id": "<id>",
  "text": "Hola, hemos recibido tu mensaje...",
  "internal": false
}
```

Cabeceras: `Authorization: Bearer <cw_live_...>` (scope `webhook`) y `X-Conversa-Signature` con el mismo secreto. Debe validar:
1) firma HMAC sobre raw body, 2) API key y scope, 3) `WebhookDelivery` existe y no se usó (idempotencia), 4) conversación pertenece al workspace de la key, 5) `Conversation.mode === 'AUTOMATIC'`, 6) mensaje saliente con `origin: 'API'` (nunca re-dispara automatización). Responder 409 si ya se procesó, 423 si modo humano, 404 si no existe la conversación.

## Reglas de modo humano

- `Conversation.mode = 'AUTOMATIC' | 'HUMAN'`.
- En modo HUMAN: se siguen registrando mensajes entrantes, el operador puede responder, y **ningún job `AI_SUGGESTION` ni automatización debe generar respuesta**. El servidor debe volver a comprobar el modo justo antes de enviar (no confiar en que n8n empezó cuando estaba automático).
- El toggle se expone en `PATCH /api/conversations/[id]` con `{ mode }`.

## Paleta y sistema visual (OBLIGATORIO)

Blanco `#FFFFFF`, blanco hueso `#F8FAFC`, azul Meta `#0866FF` (interacción principal), azul profundo `#0052CC`, marino `#14233C`, grafito `#17212B`, gris secundario `#64748B`, gris claro `#E2E8F0`, rojo cherry `#D92D40` (errores/acciones críticas). Inter, espaciado consistente, jerarquía clara, iconos Lucide, bordes discretos, radios 8–10 px, sombras mínimas, animaciones pequeñas, responsive, estados de carga/vacío/error/éxito. Sin gradientes, emojis decorativos ni tarjetas gigantes.

En `tailwind.config.ts` conserva los alias existentes (`ink`, `accent`) pero cámbialos a esta paleta: `ink.DEFAULT #17212B`, `ink.soft #334155`, `ink.muted #64748B`; `accent.DEFAULT #0866FF`, `accent.soft #EFF6FF`, `accent.border #BFDBFE`; añade `bone`, `deep`, `navy`, `line`, `cherry`. Así no hay que reescribir todos los componentes.

## Propiedad de archivos

| Agente | Archivos que crea/edita (SOLO estos) |
|---|---|
| **UI** | `tailwind.config.ts`, `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `app/(auth)/login/page.tsx`, `app/(dashboard)/layout.tsx`, `components/ui/**`, `components/layout/**`, `app/(dashboard)/dashboard/page.tsx`, `components/dashboard/**` |
| **Backend/Admin** | `app/api/teams/**`, `app/api/tags/**` (añade `[id]`), `app/api/automations/**`, `app/api/webhook-subscriptions/**`, `app/api/api-keys/**`, `app/api/dashboard/overview/route.ts`, `app/(dashboard)/teams/**`, `app/(dashboard)/tags/**`, `app/(dashboard)/automations/**`, `app/(dashboard)/settings/api-keys/**`, `components/admin/**`, `services/teams.ts`, `services/automations.ts`, `services/webhooks.ts` |
| **Telegram/n8n** | `channels/telegram/adapter.ts`, `app/api/webhooks/[channel]/route.ts`, `app/api/channels/[id]/register-webhook/route.ts`, `app/api/n8n/respond/route.ts`, ` services/n8n.ts`, `app/(dashboard)/integrations/**`, `components/integrations/**`, `n8n-crm-integration.json` |
| **Inbox/CRM** | `app/(dashboard)/inbox/**`, `components/inbox/**`, `app/(dashboard)/contacts/**`, `components/crm/**`, `app/api/conversations/**`, `app/api/contacts/**`, `services/conversations.ts`, `services/messages.ts`, `services/crm.ts` |

El orquestador posee: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.js`, `prisma/**`, `lib/**`, `scripts/**`, `docs/**`, `.env.example`, `.env*`, `vercel.json`, `README.md`, `PUBLISH.md`, `vitest.config.ts`, `tests/**`, `LICENSE`.

## Endpoints que debe crear el agente Backend/Admin

| Endpoint | Métodos | Notas |
|---|---|---|
| `/api/dashboard/overview` | GET | Métricas reales: contactos, conversaciones por status/mode/canal, mensajes in/out, leads (deals OPEN), actividad reciente (últimas 10 conversaciones). Sin datos inventados. |
| `/api/teams` | GET, POST | Listar/crear equipos del workspace. |
| `/api/teams/[id]` | GET, PATCH, DELETE | `isNavItemActive` etc. no aplica. |
| `/api/teams/[id]/members` | GET, POST, DELETE | POST `{ userId, role }`; DELETE `?userId=`. |
| `/api/tags` | GET, POST | Ya existe: conserva y añade validación/color. |
| `/api/tags/[id]` | PATCH, DELETE | Nuevo. |
| `/api/automations` | GET, POST | Reglas: `{ name, enabled, trigger, conditions, action, config }`. |
| `/api/automations/[id]` | GET, PATCH, DELETE | |
| `/api/webhook-subscriptions` | GET, POST | `{ name, url, events, enabled, secret }`. El secreto se guarda hasheado (`sha256`) y se devuelve en claro SOLO al crear. |
| `/api/webhook-subscriptions/[id]` | GET, PATCH, DELETE, POST(`/test`) | Test envía evento `conversation.updated` firmado. |
| `/api/api-keys` | GET, POST | POST `{ name, scopes }` → devuelve token una vez. |
| `/api/api-keys/[id]` | DELETE | Revocar (no borrar). |

Todas con `requireAdmin()` salvo `/api/dashboard/overview` (`requireUser()`).

## Servicios que debe exportar el agente Backend/Admin

```ts
// services/webhooks.ts
export function dispatchWebhook(input: {
  workspaceId: string
  eventType: string
  contactId?: string
  conversationId?: string
  messageId?: string
  channel?: string
  direction?: string
  content?: string
  mode?: string
}): Promise<number> // crea WebhookDelivery + encola JOB WEBHOOK_DELIVERY; devuelve # entregas

// services/automations.ts
export function runAutomations(input: { workspaceId: string; conversationId: string; messageId: string; channel: string; content: string }): Promise<void>
export function createFixedReply(input: { workspaceId: string; conversationId: string; text: string }): Promise<string> // mensaje origin=AUTOMATION

// services/teams.ts
export function listTeams(workspaceId: string): Promise<...>
export function createTeam(workspaceId: string, name: string, description?: string): Promise<...>
```

## Servicio que debe exportar el agente Telegram/n8n

```ts
// services/n8n.ts
export async function deliverWebhook(deliveryId: string): Promise<{ ok: boolean; status: number; error?: string }>
```

El job `WEBHOOK_DELIVERY` del orquestador importará `deliverWebhook` y actualizará `WebhookDelivery`.

## Notas para el agente Inbox/CRM

- `PATCH /api/conversations/[id]` acepta `mode`, `teamId`, `status`, `priority`, `assigneeId`, `subject`.
- `POST /api/conversations/[id]/messages` acepta `origin` (default `HUMAN`) y `isInternal`. Si `origin === 'AUTOMATION'|'API'`, SOLO se permite cuando `Conversation.mode === 'AUTOMATIC'`; si no, 423. Todo mensaje saliente crea `OutboxEvent` pero **no** dispara `dispatchWebhook` (eso lo hace el webhook entrante) para evitar ciclos.
- `GET /api/conversations` devuelve también `mode`, `team`, `tags`.
- `PATCH /api/contacts/[id]` acepta `customAttributes`, `notes`, `email`, `phone`, `companyId`, `name`.
- `GET /api/contacts?duplicate=<email|phone>&value=...` marcando `possibleDuplicate: true` en resultados.

## Entregable de cada agente

Al terminar: lista de archivos creados/modificados, exports clave, y desviaciones del contrato. **NO ejecutar npm install, prisma, builds ni tests** (lo hace el orquestador).
