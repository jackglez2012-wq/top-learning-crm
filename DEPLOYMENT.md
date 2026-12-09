# Despliegue — CRM conversacional Top Learning

Estado: **desplegado en Vercel** (plan Hobby), con PostgreSQL en Supabase.

- URL de producción: https://top-learning-crm-sercor1.vercel.app
- Repositorio: https://github.com/jackglez2012-wq/top-learning-crm
- Proyecto de Supabase: `top-learning-crm` (ID `bnlvocnqqswynkbtnliy`), región Americas.
- Las credenciales se configuraron como variables de entorno en Vercel; no se versionan.
- Cron de procesamiento ajustado a diario (`0 4 * * *`) por el límite del plan Hobby.

## 1. Repositorio GitHub (privado por defecto)

```powershell
$git = 'C:\Users\Jaqueline\AppData\Local\Temp\opencode\PortableGit\cmd\git.exe'
& 'C:\Program Files\GitHub CLI\gh.exe' auth login --web
& 'C:\Program Files\GitHub CLI\gh.exe' repo create top-learning-crm --private --source=. --remote=origin --push
```

Si el repo ya existe vacío:

```powershell
& $git remote add origin https://github.com/<TU_USUARIO>/top-learning-crm.git
& $git push -u origin main
```

Nunca subas `.env`, `.env.local` ni `prisma/dev.db` (están en `.gitignore`).

## 2. Base de datos (Neon o Supabase)

El código usa **SQLite solo en local**. En Vercel hay que usar PostgreSQL:

1. Crea un proyecto Postgres en Neon o Supabase.
2. Obtén dos cadenas: `DATABASE_URL` (pooler, para la app) y `DIRECT_URL` (conexión directa, para migraciones).
3. En tu máquina, con esas variables exportadas:

```powershell
npm run db:postgres
npx prisma migrate deploy --schema prisma/schema.postgres.prisma
```

La migración inicial está en `prisma/migrations/0001_init/migration.sql`.

### Supabase + RLS (opcional)

`prisma/rls-policies.sql` contiene políticas por `workspaceId` para el rol `authenticated`. La app Next.js usa la cadena de Postgres/Prisma y filtra por `workspaceId` en cada consulta; el rol `service_role` bypasa RLS. **No ejecutes el script si la app usa service_role para todo**, y no lo ejecutes en SQLite.

## 3. Variables de entorno en Vercel

Obligatorias:

| Variable | Valor |
|---|---|
| `DATABASE_URL` | `postgresql://…pooler…` |
| `DIRECT_URL` | `postgresql://…direct…` |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `ENCRYPTION_KEY` | Base64 de 32 bytes (`openssl rand -base64 32`) |
| `CRON_SECRET` | Token largo para `/api/jobs/process` y crons |
| `NEXT_PUBLIC_APP_URL` | `https://<tu-proyecto>.vercel.app` |
| `NEXT_PUBLIC_WORKSPACE_SLUG` | Slug del workspace público del help center |
| `N8N_WEBHOOK_SECRET` | Secreto compartido para HMAC con n8n |
| `ALLOW_PUBLIC_REGISTRATION` | `false` (ponlo `true` solo para crear el primer usuario) |

Opcionales: `AI_ENABLED`, `AI_PROVIDER`, `AI_MODEL`, `OPENAI_API_KEY`, `OLLAMA_BASE_URL`, `TELEGRAM_WEBHOOK_SECRET` (no hace falta si se guarda cifrado en la integración), `UPSTASH_REDIS_REST_URL`/`TOKEN`, `QSTASH_TOKEN`, `SENTRY_DSN`.

`vercel.json` ya define `buildCommand: prisma generate && next build` y dos crons.

## 4. Despliegue

1. En Vercel → **Add New → Project** → importa el repo `top-learning-crm`.
2. Framework: Next.js. Build: el de `vercel.json`. Añade las variables del paso 3.
3. Deploy. Verifica `GET https://<url>/api/health` → `{ "status": "ok" }`.
4. Con `ALLOW_PUBLIC_REGISTRATION=true` temporalmente, crea el usuario desde `/login` → "Crear cuenta". Luego vuelve a `false` y redeploy.
5. Configura el workspace y las integraciones.

## 5. Telegram

1. Crea el bot con @BotFather y obtén el token.
2. En el CRM: `/integrations` → Telegram → configurar. Guarda **bot token** y **webhook secret** (nunca se muestra el token después).
3. Pulsa **Registrar webhook** y confirma explícitamente. El CRM llama a `setWebhook` con `secret_token` y la URL `{APP_URL}/api/webhooks/telegram?token=<webhookToken>`.
4. **No configures el mismo bot con el nodo Telegram Trigger de n8n**: un bot solo puede tener un webhook. El flujo es Telegram → CRM → n8n.
5. Prueba: envía un mensaje al bot y comprueba que aparece en `/inbox`.

## 6. n8n

1. Importa `n8n-crm-integration.json`.
2. Define las variables de entorno de n8n: `CRM_URL`, `CRM_API_KEY` (token `cw_live_*`), `N8N_WEBHOOK_SECRET`.
3. En el CRM crea una suscripción en `/integrations` apuntando al Webhook URL de n8n (`/crm-inbound`) y selecciona el evento `message.created`.
4. El workflow responde con el texto fijo. El Sticky Note indica dónde sustituirlo por un modelo de IA.

## 7. Limitaciones conocidas en Vercel

- El plan Hobby permite muy pocos crons; `*/5 * * * *` puede ser limitado por Vercel. Para producción usa un scheduler externo (QStash/Inngest/cron-job) que llame a `/api/jobs/process` con `CRON_SECRET`.
- SSE funciona, pero una Function se corta al caducar; el cliente tiene polling de respaldo. Para muchas instancias configura Upstash Redis como bus.
- La cola `Job` vive en Postgres y sobrevive a reinicios; el worker local (`npm run worker`) **no** corre en Vercel.
- Sin `ENCRYPTION_KEY` o `AUTH_SECRET` en producción, la app falla en lugar de usar claves inseguras (comportamiento intencional).
- Registro público desactivado por defecto en producción.

## 8. No realizado

No se ha creado el repo remoto ni el proyecto de Vercel porque no hay sesiones de GitHub CLI/Vercel ni tokens en este entorno. Cuando se hagan, sustituye `<url>` por la URL HTTPS real que devuelva Vercel.
