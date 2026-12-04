# HANDOFF — CRM conversacional "Top Learning" (grupo E1598)

> Copia este archivo al nuevo espacio de trabajo / sesión de OpenCode Go para continuar sin perder contexto.

## 1. Estado actual

- Proyecto: `C:\Users\Jaqueline\Downloads\Top Learning`
- Repo Git local: rama `main`, **sin remote**, punto de restauración `v0.1.0-baseline` (tag).
- Stack: Next.js 15 App Router + React 19 + TypeScript + Tailwind 3 + Prisma 6 (SQLite local) + JWT/Jose + Vitest.
- Base de datos local: `prisma/dev.db` con datos ficticios de prueba (seed). **No hay datos personales reales.**
- Acceso local: `admin@conversa.local` / `admin123` (cambiar antes de producción).
- Node disponible en `C:\Users\Jaqueline\AppData\Local\nodejs-lts\node-v22.14.0-win-x64` (usa `npm.cmd`, no `npm.ps1`).
- git portable: `C:\Users\Jaqueline\AppData\Local\Temp\opencode\PortableGit\cmd\git.exe`.
- GitHub CLI: `C:\Program Files\GitHub CLI\gh.exe`, **sin sesión iniciada**.
- Vercel CLI: no instalada. `VERCEL_TOKEN`, `GH_TOKEN`, `GITHUB_TOKEN`: no configurados.

## 2. Auditoría previa (ya ejecutada)

Documentos: `docs/ARCHITECTURE.md`, `docs/RESEARCH_channels.md`, `docs/PHASE2_CONTRACT.md`.
Diagnóstico: existía base funcional real (auth, inbox 3 paneles, 8 adapters, CRM, cola durable, SSE). Huecos: sin Dashboard, Equipos, Etiquetas, Automatizaciones, modo humano, salida a n8n, API key, secretos con fallback inseguro, SQLite no compatible con Vercel.

## 3. Trabajo ya ejecutado en esta fase

1. Tag de restauración `v0.1.0-baseline`.
2. Schema ampliado y `prisma db push` aplicado: `Team`, `TeamMember`, `ApiKey`, `WebhookSubscription`, `WebhookDelivery`, `AutomationRule`; `Conversation.mode` (AUTOMATIC/HUMAN), `Conversation.teamId`, `Message.origin`, `ChannelIntegration.teamId`.
3. `lib/constants.ts` ampliado con nuevos enums; `lib/api-auth.ts` (API keys cw_live_* con hash SHA-256) y helpers HMAC en `lib/security/webhook.ts`.
4. Agentes completados:
   - **UI**: paleta nueva (blanco/#F8FAFC/azul Meta #0866FF/grafito/cherry), Inter, navegación con Dashboard/Equipos/Etiquetas/Automatizaciones, `/dashboard` con métricas reales.
   - **Backend/Admin**: APIs de teams, tags, automations, webhook-subscriptions, api-keys, dashboard overview; servicios `services/teams.ts`, `services/automations.ts`, `services/webhooks.ts`; páginas `/teams`, `/tags`, `/automations`, `/settings/api-keys`.
   - **Telegram/n8n**: `channels/telegram/adapter.ts` con `secret_token` y dedupe por `update_id`, registro de webhook con confirmación, `POST /api/n8n/respond`, `services/n8n.ts`, centro de integraciones rediseñado, `n8n-crm-integration.json`, `/integrations/api-docs`.
5. El agente de Inbox/CRM agotó el límite Free al reportar, pero **sí dejó los archivos escritos**; el orquestador los integró y corrigió. Incluye modo humano, edición de contacto, duplicados, filtros y badges de origen.

## 4. Estado final verificado

- Typecheck: 0 errores. Tests unitarios: 10/10. Build: 45 páginas OK.
- Smoke end-to-end: **21/21** (`tests/smoke.ps1`), incluido Telegram → CRM → n8n → CRM con HMAC, idempotencia y modo humano.
- Documentos: `API_DOCUMENTATION.md`, `DEPLOYMENT.md`, `TEST_REPORT.md`, `n8n-crm-integration.json`.
- Migración Postgres: `prisma/migrations/0001_init/migration.sql`; RLS opcional en `prisma/rls-policies.sql`.

## 5. Pendiente REAL (requiere credenciales del usuario)

1. Publicación en GitHub: `gh auth login` y `gh repo create top-learning-crm --private --source=. --remote=origin --push` (ver `PUBLISH.md` / `DEPLOYMENT.md`).
2. Crear proyecto Vercel + Postgres (Neon/Supabase), configurar variables y aplicar `migrate deploy` (ver `DEPLOYMENT.md`).
3. Configurar bot real de Telegram y registrar su webhook desde `/integrations` (confirmación explícita).
4. Importar `n8n-crm-integration.json` en n8n y crear la suscripción de webhook saliente.
5. Probar en producción con HTTPS y verificar `/api/health`.

Todo lo demás (código, seguridad, migración, documentación y pruebas locales) ya está ejecutado.

## 6. Comandos útiles

```powershell
$env:PATH = 'C:\Users\Jaqueline\AppData\Local\nodejs-lts\node-v22.14.0-win-x64;' + $env:PATH
& '...\npm.cmd' run typecheck
& '...\npm.cmd' test
& '...\npm.cmd' run build
& '...\npm.cmd' run dev
```

Reemplaza `...` por la ruta completa de npm.cmd.

## 7. Contrato de eventos n8n

Ver `docs/PHASE2_CONTRACT.md`. Resumen: `message.created` con `event_id`, `workspace_id`, `contact_id`, `conversation_id`, `message_id`, `channel`, `direction`, `automation_mode`, `content`, `created_at`; firma `X-Conversa-Signature: sha256=<HMAC con N8N_WEBHOOK_SECRET>`. Respuesta en `POST /api/n8n/respond` con Bearer API key scope `webhook`; 409 duplicado, 423 modo humano, 404 conversación ajena.

## 8. Regla de oro

No reconstruir desde cero. Conservar lo que funciona. No marcar pruebas como ejecutadas si no lo fueron. No publicar secretos ni URLs ficticias. Mantener datos ficticios.
