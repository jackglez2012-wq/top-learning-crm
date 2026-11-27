# Conversa CRM

CRM conversacional propio, construido desde cero: **un único inbox** para todos tus canales, con contactos, empresas, negocios, tareas, centro de ayuda y un motor de IA opcional. Alternativaoriginal, no derivada ni copiada de ningún proyecto existente.

> Diseño: minimalista, gris claro, negro y naranja. Interfaz en español.

## Qué incluye

- **Inbox unificado** con filtros por canal, estado, agente, etiqueta, búsqueda y "no leídos".
- **Respuestas salientes** con cola durable, notas internas, asignación, prioridad, etiquetas y CSAT de estado.
- **8 canales** listos para configurar: WhatsApp Cloud API, Instagram, Messenger, Telegram, Email, SMS (Twilio), LINE y Voz (Twilio). Cada uno con su apartado de credenciales/IDs, URL de webhook copiable, instrucciones y prueba de conexión.
- **Adapters de canal** con contrato único (`normalizeInbound`, `sendMessage`, `verifyWebhook`, `getSetupInfo`, `healthCheck`). Modo demo sin credenciales.
- **CRM**: contactos, empresas, pipeline/kanban de negocios, tareas vencidas y timeline de actividades.
- **Help center**: colecciones, artículos Markdown y sitio público en `/help/[slug]`.
- **IA opcional**: proveedor OpenAI-compatible, Ollama o proveedor local sin red; sugerencias, resúmenes, clasificación y RAG básico sobre la base de conocimiento.
- **Tiempo real** vía SSE con fallback de polling, y **trabajos en background** con reintentos y backoff exponencial.
- **Listo para Vercel**: Next.js 15 App Router, `vercel.json` con crons, generación de esquema PostgreSQL y variables documentadas.

## Arranque rápido (local)

Requisito: Node.js 20+.

```bash
npm install
cp .env.example .env
npm run db:setup     # prisma db push + seed
npm run dev
```

Abre http://localhost:3000 y entra con:

- **Email:** `admin@conversa.local`
- **Contraseña:** `admin123`

> Cambia la contraseña y los secretos antes de usar la app con datos reales.

El seed crea un workspace de ejemplo, 8 integraciones (sin conectar), un contacto, una conversación, etiquetas, pipeline, artículo del help center y la configuración de IA desactivada.

## Probar un webhook (modo demo)

Cada integración tiene una URL así:

```
http://localhost:3000/api/webhooks/telegram?token=demo-telegram-token
```

Ejemplo de mensaje entrante simulado:

```bash
curl -X POST 'http://localhost:3000/api/webhooks/telegram?token=demo-telegram-token' \
  -H 'Content-Type: application/json' \
  -d '{"update_id":1,"message":{"message_id":1,"from":{"id":123,"first_name":"Cliente"},"chat":{"id":123},"text":"Hola"}}'
```

El mensaje aparece en `/inbox`. Reenviar el mismo payload **no duplica** el mensaje (deduplicación por ID externo).

Para procesar la cola localmente:

```bash
npm run worker
```

O llama a `POST /api/jobs/process`.

## Configuración

Copia `.env.example` a `.env.local` (o `.env`) y ajusta:

| Variable | Uso |
|---|---|
| `DATABASE_URL` | SQLite local (`file:./dev.db`); PostgreSQL/Neon en producción |
| `AUTH_SECRET` | Firma de la sesión JWT |
| `ENCRYPTION_KEY` | Base64 de 32 bytes para cifrar credenciales de canales (AES-256-GCM) |
| `NEXT_PUBLIC_APP_URL` | URL pública, usada para construir los webhooks |
| `CRON_SECRET` | Protege los endpoints de cron en producción |
| `AI_ENABLED`, `AI_PROVIDER`, `AI_MODEL`, `OPENAI_API_KEY`, `OLLAMA_BASE_URL` | Motor de IA opcional |
| Variables por canal | Ver `.env.example` y la documentación de cada adapter |

Las credenciales de cada cuenta se guardan **cifradas en la base de datos**, no en variables de entorno.

## Despliegue en Vercel

1. Crea una base de datos PostgreSQL (Neon/Supabase) y obtén `DATABASE_URL` (pooler) y `DIRECT_URL`.
2. En Vercel configura las variables de entorno de la tabla anterior con `DATABASE_PROVIDER=postgresql`.
3. build command: `prisma generate && next build` (ya está en `vercel.json`).
4. Genera el esquema Postgres y aplica migraciones:

```bash
npm run db:postgres
npx prisma migrate dev --schema prisma/schema.postgres.prisma --name init
npx prisma migrate deploy --schema prisma/schema.postgres.prisma
```

> SQLite es **solo para desarrollo local**: el filesystem de Vercel es efímero.

`vercel.json` programa `/api/jobs/process` cada 5 minutos y `/api/cron/daily-metrics` diariamente. Para producción se recomienda además una cola externa (QStash/Inngest) que llame al mismo endpoint.

## Estructura

```
app/            páginas y Route Handlers (Next.js App Router)
channels/       adapters de los 8 canales + registry
components/     UI, inbox, CRM, integraciones, help, IA, reportes
services/       lógica de negocio independiente de React
lib/            prisma, auth, seguridad, realtime, IA, cola de jobs
prisma/         esquema canónico (SQLite) + seed
docs/           arquitectura, investigación de APIs y contrato de implementación
scripts/        conmutador de BD y worker local
```

Ver `docs/ARCHITECTURE.md` para el modelo de datos, contratos y decisiones de diseño; `docs/RESEARCH_channels.md` para endpoints, firmas y límites de cada proveedor.

## Verificación

```bash
npm run typecheck
npm run build
npm test
```

## Licencia

MIT. Código original escrito para este proyecto.
