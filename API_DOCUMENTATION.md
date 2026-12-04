# API del CRM — documentación de endpoints implementados

Base URL local: `http://localhost:3000`. Todas las respuestas siguen `{ "data": ... }` o `{ "error": { "code", "message" } }`.

## Autenticación

| Tipo | Cómo se envía | Uso |
|---|---|---|
| Sesión de UI | Cookie httpOnly `conversa_session` (JWT HS256, 7 días) | Todas las rutas `/api/*` salvo las públicas |
| API key | `Authorization: Bearer cw_live_<prefijo>_<secreto>` | `/api/n8n/respond` (scope `webhook`) |
| Firma HMAC | `X-Conversa-Signature: sha256=<hex>` | Webhooks salientes y callbacks de n8n |
| Webhook de canal | `?token=<webhookToken>` + firma del proveedor | `/api/webhooks/[channel]` |
| Cron | `Authorization: Bearer <CRON_SECRET>` (obligatorio en producción) | `/api/jobs/process`, `/api/cron/*` |

Las rutas protegidas sin cookie devuelven **401 JSON** (no un redirect HTML).

Rutas públicas: `/api/auth/*`, `/api/health`, `/api/webhooks/*`, `/api/stream`, `/api/jobs/process`, `/api/cron/*`, `/api/n8n/respond`.

## Errores habituales

| Código HTTP | `error.code` | Significado |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body/query no válido (Zod) |
| 401 | `UNAUTHORIZED` / `INVALID_SIGNATURE` | Sin sesión, API key inválida o firma incorrecta |
| 403 | `FORBIDDEN` | Rol/workspace sin permiso |
| 404 | `NOT_FOUND` / `DELIVERY_NOT_FOUND` | Recurso inexistente o de otro workspace |
| 409 | `CONFLICT` / `ALREADY_PROCESSED` | Duplicado o evento ya respondido |
| 423 | `MODE_HUMAN` | Conversación en modo humano: automatización bloqueada |
| 429 | `RATE_LIMITED` | Demasiadas peticiones |

---

## Auth y salud

| Método | Ruta | Body | Respuesta |
|---|---|---|---|
| POST | `/api/auth/login` | `{ email, password }` | `{ data: { ok: true } }` + cookie |
| POST | `/api/auth/register` | `{ name, email, password, workspaceName }` | Crea workspace + OWNER. En producción requiere `ALLOW_PUBLIC_REGISTRATION=true` |
| POST | `/api/auth/logout` | — | Borra cookie |
| GET | `/api/health` | — | `{ status, database, timestamp }` |

## Dashboard y CRM

| Método | Ruta | Body / query | Respuesta |
|---|---|---|---|
| GET | `/api/dashboard/overview` | — | `totals`, `conversations`, `messages`, `byMode`, `byChannel[]`, `recent[]`, `generatedAt` |
| GET/POST | `/api/contacts` | `?search=&tagId=&duplicate=email\|phone&value=&excludeId=` | Lista / contacto creado (incluye `possibleDuplicate`) |
| GET/PATCH/DELETE | `/api/contacts/[id]` | `name,email,phone,companyId,notes,customAttributes` | Detalle / actualizado |
| GET/POST | `/api/companies` | — | Lista / creada |
| GET/PATCH/DELETE | `/api/companies/[id]` | — | Detalle / actualizada |
| GET | `/api/pipelines` | — | Pipeline con `stages` |
| POST | `/api/pipelines` | `{ name, stages? }` | Pipeline |
| GET/POST | `/api/deals` | `title,stageId,contactId,companyId,amountCents...` | Lista / negocio |
| GET/PATCH/DELETE | `/api/deals/[id]` | `stageId,status,amountCents...` | Mover etapa cambia `stageId` y persiste |
| GET/POST | `/api/tasks` | `?status=&assigneeId=&overdue=` | Lista / tarea |
| GET/PATCH/DELETE | `/api/tasks/[id]` | `status` (DONE fija `completedAt`) | Tarea |
| GET/POST | `/api/tags` | `{ name, color }` | Etiquetas (POST admin) |
| PATCH/DELETE | `/api/tags/[id]` | `{ name, color }` | Etiqueta |
| GET/POST | `/api/activities` | `contactId`/`companyId`/`dealId`, `type`, `subject`, `body` | Timeline / actividad |

## Bandeja unificada

| Método | Ruta | Body / query | Respuesta |
|---|---|---|---|
| GET | `/api/conversations` | `?channel=&status=&assigneeId=&tagId=&unread=&search=&mode=&teamId=&contactId=&limit=&cursor=` | `{ items, total, nextCursor }`; cada item incluye `mode`, `team`, `tags`, `contact` |
| GET/PATCH | `/api/conversations/[id]` | `status,priority,assigneeId,teamId,mode,subject` | `mode: HUMAN` pausa automatización |
| GET/POST | `/api/conversations/[id]/messages` | `body, isInternal, origin` | Historial / mensaje creado; `origin=API\|AUTOMATION` devuelve 423 si modo HUMAN |
| POST | `/api/conversations/[id]/read` | — | `unreadCount = 0` |
| POST/DELETE | `/api/conversations/[id]/tags` | `{ tagId }` | Añadir/quitar etiqueta |
| GET | `/api/conversations/options` | — | Opciones para filtros (agentes, equipos, etiquetas) |
| PATCH/DELETE | `/api/messages/[id]` | `status, error` | Corregir estado / borrar mensaje local |

## Equipos, automatizaciones y webhooks

| Método | Ruta | Body | Respuesta |
|---|---|---|---|
| GET/POST | `/api/teams` | `{ name, description? }` | Equipos |
| GET/PATCH/DELETE | `/api/teams/[id]` | — | Equipo |
| GET/POST | `/api/teams/[id]/members` | `{ userId, role }` (LEAD/MEMBER) | Miembros |
| DELETE | `/api/teams/[id]/members?userId=` | — | Quitar miembro |
| GET/POST | `/api/automations` | `{ name, enabled, trigger, conditions, action, config }` | Reglas |
| GET/PATCH/DELETE | `/api/automations/[id]` | — | Regla |
| GET/POST | `/api/webhook-subscriptions` | `{ name, url, events[], enabled, secret? }` | Suscripción; el `secret` en claro **solo** en la creación |
| GET/PATCH/DELETE | `/api/webhook-subscriptions/[id]` | — | Suscripción |
| POST | `/api/webhook-subscriptions/[id]/test` | — | Envía evento de prueba firmado |
| GET/POST | `/api/api-keys` | `{ name, scopes[] }` | Claves; el `token` en claro **solo** en la creación |
| DELETE | `/api/api-keys/[id]` | — | Revoca (`revokedAt`), no borra |

## Canales, webhooks entrantes y n8n

| Método | Ruta | Body / query | Respuesta |
|---|---|---|---|
| GET/POST | `/api/channels` | `{ channel, name, identifier, credentials, config }` | Integraciones |
| GET/PATCH/DELETE | `/api/channels/[id]` | — | Integración (credenciales cifradas) |
| GET | `/api/channels/[id]/setup` | — | `getSetupInfo`: URL de webhook, campos, scopes, pasos |
| POST | `/api/channels/[id]/test` | — | `healthCheck` real; actualiza `status`/`lastError` |
| POST | `/api/channels/[id]/register-webhook` | `{ confirm: true }` | Registra `setWebhook` de Telegram con `secret_token`. Sin `confirm` → 428 |
| GET/POST | `/api/webhooks/[channel]?token=` | Payload del proveedor | GET = challenge de Meta; POST = normaliza, deduplica y persiste. 200 rápido |
| GET | `/api/stream?since=` | — | SSE `message.created\|conversation.updated\|suggestion.ready` + heartbeat |
| POST | `/api/n8n/respond` | `{ event_id, conversation_id, text, internal:false }` | Crea respuesta `origin: API` si modo AUTOMATIC; 409 duplicado, 423 humano |

### Contrato de evento hacia n8n

```json
{
  "event": "message.created",
  "event_id": "<id de WebhookDelivery>",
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

Cabeceras: `X-Conversa-Event`, `X-Conversa-Delivery`, `X-Conversa-Signature: sha256=<HMAC-SHA256 del raw body con N8N_WEBHOOK_SECRET>`.

Para responder, n8n hace `POST /api/n8n/respond` con la API key, la firma y el mismo `event_id`. Un mismo `event_id` solo se acepta una vez.

## IA, help center y reportes

| Método | Ruta | Body | Respuesta |
|---|---|---|---|
| POST | `/api/ai/suggestions` | `{ conversationId, kind? }` | Encola job `AI_SUGGESTION` (202) |
| PATCH | `/api/ai/suggestions/[id]` | `{ status: ACCEPTED\|DISCARDED }` | Auditoría de la sugerencia |
| POST | `/api/ai/search` | `{ query }` | Chunks relevantes + respuesta |
| GET/POST | `/api/articles` | `title,slug,body,status,collectionId,locale` | Artículos |
| GET/PATCH/DELETE | `/api/articles/[id]` | — | Artículo; publicar fija `publishedAt` |
| GET/POST | `/api/collections` | `{ name, slug }` | Colecciones |
| GET/PATCH/DELETE | `/api/collections/[id]` | — | Colección |
| GET | `/api/reports/overview` | `?from=&to=` | Agregaciones |
| GET | `/api/reports/export?type=conversations\|deals` | — | CSV con BOM UTF-8 |

## Cola y crons

| Método | Ruta | Auth | Respuesta |
|---|---|---|---|
| GET/POST | `/api/jobs/process` | `CRON_SECRET` en producción | Procesa hasta 20 jobs: envíos, IA, indexación, entrega de webhooks y métricas |
| GET/POST | `/api/cron/daily-metrics` | `CRON_SECRET` en producción | Encola y procesa métricas diarias |

> `n8n-crm-integration.json` contiene un workflow importable con Webhook → IF → Set → HTTP Request y un Sticky Note para sustituir la respuesta fija por un modelo de IA.
