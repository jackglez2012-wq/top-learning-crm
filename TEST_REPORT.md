# Informe de pruebas — 4 de diciembre de 2026

Entorno: Windows, Node 22.14.0, Next.js 15.5.29, Prisma 6.19.3 sobre SQLite local. Datos **ficticios** (`@ejemplo.ficticio`, teléfonos inventados). No se usaron datos personales reales.

## Pruebas ejecutadas y aprobadas

| Prueba | Comando / método | Resultado |
|---|---|---|
| Tipado TypeScript | `npm run typecheck` | APROBADA (0 errores) |
| Tests unitarios | `npm test` | APROBADA (3 archivos, 10/10 pruebas) |
| Build de producción | `npm run build` | APROBADA (45 páginas + rutas API compiladas) |
| Workflow n8n | Parseo JSON | APROBADA (6 nodos: webhook, if, set, code, httpRequest, stickyNote) |
| Smoke funcional end-to-end | `tests/smoke.ps1` | APROBADA (21/21) |

### Detalle del smoke (21/21)

| # | Prueba | Resultado | Evidencia |
|---|---|---|---|
| 1 | `/api/health` | APROBADA | `status=ok`, `database=ok` |
| 2 | Acceso sin sesión rechazado | APROBADA | HTTP 401 JSON (no redirect) |
| 3 | Login admin | APROBADA | cookie httpOnly |
| 4 | Dashboard con datos reales | APROBADA | `totals.contacts` desde Prisma |
| 5 | Crear contacto ficticio | APROBADA | ID persistido |
| 6 | Editar contacto + `customAttributes` | APROBADA | notas conservadas tras GET |
| 7 | Crear etiqueta | APROBADA | ID persistido |
| 8 | Cambiar conversación a modo HUMANO | APROBADA | `mode=HUMAN` |
| 9 | Bloqueo de respuesta automática en humano | APROBADA | HTTP 423 `MODE_HUMAN` |
| 10 | Respuesta manual del operador | APROBADA | mensaje creado |
| 11 | Volver a modo AUTOMÁTICO | APROBADA | `mode=AUTOMATIC` |
| 12 | Crear suscripción n8n con secreto | APROBADA | secreto devuelto una sola vez |
| 13 | Crear API key `cw_live_*` | APROBADA | token devuelto una vez |
| 14 | Webhook entrante de Telegram | APROBADA | `processed=1` |
| 15 | Reenvío del mismo `update_id` | APROBADA | `processed=0` (sin duplicados) |
| 16 | Worker de jobs | APROBADA | entregas procesadas |
| 17 | Payload hacia n8n con firma HMAC | APROBADA | `event=message.created`, `content` correcto, cabecera `sha256=` |
| 18 | Respuesta desde n8n (`/api/n8n/respond`) | APROBADA | HTTP 200, mensaje `origin=API` en cola |
| 19 | Idempotencia de la respuesta n8n | APROBADA | HTTP 409 `ALREADY_PROCESSED` |
| 20 | Persistencia tras nueva sesión | APROBADA | notas del contacto intactas |
| 21 | Logout | APROBADA | cookie borrada |

## Verificación visual

Con el build de producción servido en `localhost:3100` se comprobó por DOM/CSS calculado:

- Fondo `rgb(248,250,252)` → `#F8FAFC` (blanco hueso).
- Botón primario `rgb(8,102,255)` → `#0866FF` (azul Meta).
- Navegación lateral real: Dashboard, Bandeja, Contactos, Pipeline comercial, Equipos, Etiquetas, Automatizaciones, Integraciones, Centro de ayuda, Reportes, Configuración, Asistente IA, Claves API.

No se generaron capturas porque la herramienta de navegador no pudo fijar una pestaña visible en este entorno; la verificación es de estilos calculados y texto del DOM, no una captura de pantalla.

## Pruebas NO ejecutadas (pendientes de credenciales/entorno)

| Prueba | Motivo |
|---|---|
| Despliegue en Vercel y URL HTTPS | Sin Vercel CLI ni token; tampoco sesión de GitHub CLI |
| Bot real de Telegram (`setWebhook` con token real) | Sin token de BotFather; el smoke usó modo demo local |
| Workflow importado en n8n Cloud | Sin instancia/credenciales de n8n; se validó el JSON y el contrato HTTP con un servidor mock local |
| Migraciones en PostgreSQL/Neon | Sin cadena de conexión; se generó el SQL pero no se aplicó |
| RLS en Supabase | Sin proyecto Supabase; el script está preparado y documentado |
| Separación multi-usuario completa | Se verificó acceso anónimo rechazado; falta probar dos usuarios de workspaces distintos |
| Envío real por WhatsApp/Instagram/Messenger/Email/SMS/LINE/Voz | Sin credenciales de proveedores; esos canales están marcados como pendientes |

## Correcciones relevantes durante las pruebas

- Doble conteo de `attempts` en la cola (claim + fallo) → corregido.
- Firma de webhooks salientes: `deliveredAt` se usaba como "ya respondido" y bloqueaba a n8n → se añadió `respondedAt` distinto.
- Rutas API protegidas redirigían a HTML → ahora devuelven 401 JSON.
- Secretos con fallback inseguro en producción (`AUTH_SECRET`, `ENCRYPTION_KEY`, crons) → ahora fallan/requieren configuración.
- Dependencia nativa de Windows eliminada de `package.json` para no romper el build en Vercel/Linux.
- Instalación corrupta de TypeScript y binaries de esbuild reparada.
