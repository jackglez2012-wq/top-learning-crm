# Investigación: APIs oficiales de canales para CRM conversacional (2026)

Documento de investigación técnica. Fuentes: documentación oficial de Meta, Telegram, Google, Microsoft, Twilio, LINE y Vercel. Las URLs citadas al final de cada sección son la referencia vigente consultada en noviembre de 2026. **No contiene código de aplicación**; los `curl` son solo ejemplos de contrato de API.

> Convención: usar siempre la versión de Graph API más reciente disponible (ej. `v27.0` a nov/2026; Instagram Login docs muestran `v26.0`). Fijar la versión en el código y revisar el changelog de Meta cada trimestre.

---

## 1. WhatsApp Cloud API (Meta Graph API)

**Base URL:** `https://graph.facebook.com/{VERSION}` · **Autenticación:** `Authorization: Bearer <SYSTEM_USER_TOKEN>`

**Enviar texto:** `POST /{VERSION}/{WHATSAPP_BUSINESS_PHONE_NUMBER_ID}/messages`

```bash
curl 'https://graph.facebook.com/v27.0/106540352242922/messages' \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer EAAJB...' \
  -d '{"messaging_product":"whatsapp","recipient_type":"individual",
       "to":"+16505551234","type":"text","text":{"body":"Hola!"}}'
```

- Alternativa sin número de teléfono: usar `"recipient":"US.13491208655302741918"` (BSUID) y omitir `to`. Si el usuario adoptó username, `wa_id`/`from` pueden faltar: **identificar al usuario por BSUID** (`user_id` / `from_user_id`), no solo por teléfono.
- Respuesta: `{"messaging_product":"whatsapp","contacts":[{"input":"...","wa_id":"..."}],"messages":[{"id":"wamid...."}]}`. Solo significa *aceptado*; el estado real llega por webhook (`sent`/`delivered`/`read`).

**Webhook entrante:** `POST` a tu callback. Estructura: `object: "whatsapp_business_account"`, `entry[].changes[].value` con `metadata` (`display_phone_number`, `phone_number_id`), `contacts[]`, `messages[]` (`{from, id, timestamp, type, text:{body}}`) o `statuses[]` para mensajes salientes.
- **Verificación GET:** Meta envía `?hub.mode=subscribe&hub.challenge=<CHALLENGE>&hub.verify_token=<TOKEN>`; responder `200` con el `hub.challenge` si el token coincide, si no `4xx`.
- **Firma:** cabecera `X-Hub-Signature-256: sha256=<hmac>`. HMAC-SHA256 del **raw body** con `META_APP_SECRET` (Meta calcula sobre la representación Unicode escapada y hex en minúsculas). Responder `200` rápido; reintentos hasta 7 días → **deduplicar por `messages[].id` / `statuses[].id`**. Payload máx. 3 MB (por debajo del límite de body de Vercel, ver sección final).

**Variables de entorno sugeridas:** `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WABA_ID`, `WHATSAPP_VERIFY_TOKEN`, `META_APP_ID`, `META_APP_SECRET`.

**Configuración y límites:**
1. App de Meta (tipo Business) + producto WhatsApp; WABA (Messaging Account), número de negocio verificado y **verificación de negocio** (Meta Business Verification) para acceso a producción.
2. Permisos `whatsapp_business_messaging` (mensajes/llamadas) y `whatsapp_business_management` (resto); Advanced Access vía App Review para atender cuentas de terceros. System user con token de larga duración (usar token temporal solo en pruebas).
3. Configurar Callback URL + Verify Token en App Dashboard y suscribir campo `messages` (y `message_template_status_update`, etc. según necesidad).
4. **Ventana de servicio de 24 h:** se abre cuando el usuario escribe o llama y se reinicia con cada nuevo mensaje. Dentro de ella se pueden enviar *service messages* free-form (texto, media, interactivos, reacciones). Fuera de ella, solo **plantillas aprobadas** (marketing / utility / authentication). Requiere opt-in del usuario.
5. Calidad del número según feedback de los últimos 7 días → define messaging limits (tiers). TTL de entrega: 30 días (plantillas de autenticación: 10 min). Plantillas de autenticación no se pueden enviar a BSUID.
6. El orden de entrega de varios mensajes no está garantizado: esperar webhook `delivered` antes de enviar el siguiente si el orden importa.

Refs: https://developers.facebook.com/docs/whatsapp/cloud-api/get-started · https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-messages · https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks · https://developers.facebook.com/docs/whatsapp/webhooks/create-webhook-endpoint

---

## 2. Instagram Messaging

Existen **dos caminos**: (A) cuenta Instagram Professional **vinculada a una Facebook Page** → Messenger Platform en `graph.facebook.com`; (B) **sin Page vinculada** → Instagram API con Instagram Login en `graph.instagram.com`. Meta recomienda la vía (B) para integraciones nuevas.

**Base URL:** `https://graph.facebook.com/{VERSION}` (A) o `https://graph.instagram.com/{VERSION}` (B)

**Enviar texto (A):** `POST /{VERSION}/me/messages?access_token=<PAGE_ACCESS_TOKEN>` (o `/{PAGE_ID}/messages`)

```bash
curl -i -X POST "https://graph.facebook.com/v27.0/me/messages?access_token=PAGE_TOKEN" \
  --data 'recipient={"id":"IGSID"}&message={"text":"Hola desde IG"}'
```

**Enviar texto (B):** `POST /{VERSION}/{IG_ID}/messages`

```bash
curl -X POST "https://graph.instagram.com/v26.0/IG_ID/messages" \
  -H 'Authorization: Bearer IG_USER_ACCESS_TOKEN' -H 'Content-Type: application/json' \
  -d '{"recipient":{"id":"IGSID"},"message":{"text":"Hola desde IG"}}'
```

`IGSID` = Instagram-scoped ID del remitente, tomado de `entry[].messaging[].sender.id` del webhook. Respuesta: `{recipient_id, message_id}`.

**Webhook entrante:** `object: "instagram"`, `entry[]` con `id` (IG account ID), `time`, `messaging[]` → `{sender:{id}, recipient:{id}, timestamp, message:{mid, text}}`, `postback`, `reaction`, etc. `is_echo: true` indica mensaje enviado por tu cuenta: **ignorar**. Campos: `messages`, `messaging_postbacks`, `message_reactions`, `messaging_seen` (vía A).
- **GET de verificación** idéntico a Meta (`hub.mode`, `hub.verify_token`, `hub.challenge`).
- **Firma:** `X-Hub-Signature-256` HMAC-SHA256 del payload con el **App Secret** (misma técnica que Messenger/WhatsApp; sobre Unicode escapado, hex minúsculas). Responder `200` en ≤5 s; reintentos ~36 h → deduplicar por `message.mid` y omitir `is_echo`.

**Variables sugeridas:** `IG_PAGE_ID`, `IG_ACCOUNT_ID`, `IG_ACCESS_TOKEN` (o `IG_USER_ACCESS_TOKEN`), `IG_VERIFY_TOKEN`, `META_APP_SECRET`.

**Configuración y límites:**
1. Cuenta Professional (business o creator). Vía A: Page vinculada, permisos `instagram_manage_messages` + `pages_manage_metadata` (+ `instagram_basic`). Vía B: `instagram_business_basic` + `instagram_business_manage_messages`.
2. App publicada; **Advanced Access / App Review** para servir cuentas que no te pertenecen. Con Standard Access solo se puede escribir a personas con rol en la app.
3. Suscribir la cuenta: `POST /{PAGE_ID}/subscribed_apps?subscribed_fields=messages` o `POST graph.instagram.com/v26.0/me/subscribed_apps?subscribed_fields=messages&access_token=...` → `{"success":true}`.
4. **Ventana de 24 h** igual que Messenger; fuera de ella se requieren tags (p. ej. respuesta de agente humano) aprobados.
5. Texto UTF-8 ≤ 1000 bytes; media: imagen png/jpeg ≤8 MB, audio/video/pdf ≤25 MB. No se soportan GIF/sticker entrantes (no disparan webhook) ni media "view once".
6. Los mensajes solo se pueden enviar **después** de que el usuario haya escrito a la cuenta.

Refs: https://developers.facebook.com/docs/instagram-messaging/overview · https://developers.facebook.com/docs/messenger-platform/instagram/features/send-message · https://developers.facebook.com/docs/instagram-messaging/webhooks · https://developers.facebook.com/documentation/business-messaging/instagram-messaging/features/send-message

---

## 3. Facebook Messenger

**Base URL:** `https://graph.facebook.com/{VERSION}` · **Auth:** Page Access Token (`?access_token=` o Bearer)

**Enviar texto:** `POST /{VERSION}/{PAGE_ID}/messages`

```bash
curl -X POST -H "Content-Type: application/json" -d '{
  "recipient":{"id":"<PSID>"},
  "messaging_type":"RESPONSE",
  "message":{"text":"Hola, mundo!"}
}' "https://graph.facebook.com/v27.0/<PAGE_ID>/messages?access_token=<PAGE_ACCESS_TOKEN>"
```

Respuesta: `{recipient_id, message_id}`. Errores comunes: 100 (permisos), 190 (token expirado), 100 (parámetro inválido).

**Webhook entrante:** `object: "page"`, `entry[].messaging[]` con `{sender:{id}, recipient:{id}, timestamp, message:{mid,text}}` o `postback:{payload}`. El `sender.id` es el **PSID** (Page-scoped ID) usado para responder.
- **GET:** `hub.mode=subscribe&hub.verify_token=...&hub.challenge=...` → devolver el challenge con 200.
- **Firma:** `X-Hub-Signature-256: sha256=<HMAC-SHA256(payload, APP_SECRET)>`, calculado sobre la forma Unicode escapada (hex minúsculas). Responder 200 en ≤5 s (App Review menciona 20 s; diseñar para 5). Tras 1 h de fallos Meta desuscribe la app de la Page → hay que volver a suscribir. No hay API de histórico: persistir los payloads.

**Variables sugeridas:** `MESSENGER_PAGE_ID`, `MESSENGER_PAGE_TOKEN`, `META_VERIFY_TOKEN`, `META_APP_ID`, `META_APP_SECRET`.

**Configuración y límites:**
1. App + producto Messenger; permisos `pages_messaging`, `pages_manage_metadata`, `pages_show_list`, `business_management`, `public_profile`; App Review si aplica a Pages de terceros.
2. Obtener Page Access Token desde un User Token de larga duración (`GET /me/accounts`): los Page tokens derivados no expiran salvo revocación.
3. Suscribir la Page: `POST graph.facebook.com/<PAGE_ID>/subscribed_apps?subscribed_fields=messages,messaging_postbacks&access_token=...`. Callback URL HTTPS con certificado válido (no self-signed).
4. **Ventana estándar de 24 h** desde el último mensaje del usuario; fuera de ella: tags de mensajería (aprobados) o mensajes patrocinados. Suscribir `message_deliveries` y `message_reads` para estados (en Instagram: `messaging_seen`).
5. Envío a número de teléfono requiere verificación reciente del número y esperar 24 h.

Refs: https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages · https://developers.facebook.com/docs/messenger-platform/webhook · https://developers.facebook.com/docs/messenger-platform/getting-started/quick-start

---

## 4. Telegram Bot API

**Base URL:** `https://api.telegram.org/bot<BOT_TOKEN>/` · **Auth:** el token va en la propia URL (mantener secreto). Soporta GET y POST; parámetros por query, JSON, form-urlencoded o multipart.

**Enviar texto:** `POST /sendMessage`

```bash
curl -X POST "https://api.telegram.org/bot<TOKEN>/sendMessage" \
  -H 'Content-Type: application/json' \
  -d '{"chat_id":"<CHAT_ID>","text":"Hola desde Telegram","parse_mode":"HTML"}'
```

Respuesta: `{"ok":true,"result":{ ...Message... }}`. También se puede responder a un webhook con `{"method":"sendMessage","chat_id":...,"text":...}` en el body de la respuesta.

**Webhook entrante:** `setWebhook` con `url` HTTPS; Telegram envía `POST` con un **Update** JSON: `{update_id, message:{message_id, from:{id,...}, chat:{id,...}, text}}`, `callback_query`, `edited_message`, etc.
- **Seguridad:** no hay HMAC. Usar `secret_token` (1–256 chars, `[A-Za-z0-9_-]`) en `setWebhook`: Telegram lo devuelve en `X-Telegram-Bot-Api-Secret-Token`. Comparar ese valor; además usar una ruta no adivinable.
- **Red:** solo IPv4, puertos 443/80/88/8443, TLS 1.2+, certificado válido o self-signed subido vía `certificate` (InputFile), sin redirects. `max_connections` 1–100 (default 40), `allowed_updates` para filtrar, `drop_pending_updates` para descartar cola.
- `getUpdates` y `setWebhook` son **mutuamente excluyentes**. Los updates se guardan como máximo 24 h; si la respuesta no es 2xx, Telegram reintenta y abandon tras varios intentos.

**Variables sugeridas:** `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_WEBHOOK_URL` (y `TELEGRAM_BOT_USERNAME` opcional).

**Configuración y límites:** crear bot con @BotFather; no requiere verificación de negocio ni ventana de 24 h para responder. Límite global aproximado de ~30 mensajes/s; `chat_id` se obtiene del webhook (`message.chat.id`). Para archivos grandes o webhook HTTP/local se puede usar un Bot API Server propio.

Refs: https://core.telegram.org/bots/api · https://core.telegram.org/bots/api#sendmessage · https://core.telegram.org/bots/api#setwebhook · https://core.telegram.org/bots/faq

---

## 5. Gmail API (email entrante/saliente)

**Base URL:** `https://gmail.googleapis.com/gmail/v1` · **Auth:** OAuth 2.0 (Bearer) o service account con domain-wide delegation en Workspace.

**Enviar texto:** `POST /users/{userId}/messages/send` con un mensaje RFC 2822 completo en base64url (`raw`). No hay campo `text`: hay que construir MIME (`From`, `To`, `Subject`, `Content-Type`, cuerpo).

```bash
curl -X POST "https://gmail.googleapis.com/gmail/v1/users/me/messages/send" \
  -H 'Authorization: Bearer <ACCESS_TOKEN>' -H 'Content-Type: application/json' \
  -d '{"raw":"<BASE64URL_DE_RFC2822>"}'
```

**Webhook entrante (no nativo):** Gmail usa **Cloud Pub/Sub**.
1. Crear topic y dar permiso de publish a `gmail-api-push@system.gserviceaccount.com` (`roles/pubsub.publisher`).
2. `POST /users/me/watch` con `{"topicName":"projects/<proj>/topics/<topic>","labelIds":["INBOX"],"labelFilterBehavior":"INCLUDE"}`. Respuesta: `{historyId, expiration}`.
3. La suscripción push envía `POST` a tu HTTPS: `{"message":{"data":"<base64url>","messageId":"...","publishTime":"..."},"subscription":"..."}`. `data` decodificado = `{"emailAddress":"...","historyId":"..."}`.
4. Responder `2xx` para **confirmar** (si no, Pub/Sub reintenta). Luego `users.history.list(startHistoryId=<guardado>, historyTypes=["messageAdded"])` y `users.messages.get(id)` por cada mensaje.
5. **Renovar `watch` al menos cada 7 días** (recomendado diariamente; expira silenciosamente). Un `historyId` con >~7 días devuelve 404 → resync completo con `messages.list`.

**Firma/seguridad:** Pub/Sub no usa HMAC aquí; la protección estándar es adjuntar un **token OIDC** a la suscripción push y verificar el JWT (issuer `https://accounts.google.com`, audience de tu URL, firma con JWKS) o usar un token secreto en la URL. Verificar que el `emailAddress` notificado pertenece a un buzón autorizado.

**Variables sugeridas:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` (o `GOOGLE_SERVICE_ACCOUNT_JSON`), `GMAIL_TOPIC_NAME`, `GMAIL_PUBSUB_SUBSCRIPTION`, `GMAIL_WATCH_LABELS`.

**Configuración y límites:** proyecto en Google Cloud, habilitar Gmail API, pantalla de consentimiento OAuth (usuarios de prueba si está en testing), scopes: `gmail.send` para enviar; `gmail.modify`/`gmail.readonly` para `watch`+`history`. Rate limit de notificaciones: **1 evento/s por usuario** (los excedentes se descartan); evitar bucles de notificación. Cuotas de Gmail API por usuario/proyecto según plan.

Refs: https://developers.google.com/gmail/api/guides/push · https://developers.google.com/workspace/gmail/api/reference/rest/v1/users/watch · https://developers.google.com/workspace/gmail/api/reference/rest · https://developers.google.com/gmail/api/guides

---

## 6. Microsoft Graph (email de Microsoft 365 / Outlook)

**Base URL:** `https://graph.microsoft.com/v1.0` · **Auth:** OAuth 2.0 Bearer (delegado o application), permiso **`Mail.Send`**.

**Enviar texto:** `POST /me/sendMail` o `POST /users/{id|userPrincipalName}/sendMail`

```bash
curl -X POST "https://graph.microsoft.com/v1.0/me/sendMail" \
  -H 'Authorization: Bearer <TOKEN>' -H 'Content-Type: application/json' \
  -d '{"message":{"subject":"Hola","body":{"contentType":"Text","content":"Mensaje"},
       "toRecipients":[{"emailAddress":{"address":"dest@example.com"}}]},
       "saveToSentItems":false}'
```

Devuelve **202 Accepted** (no confirma entrega). Alternativa MIME: body string en base64 con `Content-Type: text/plain`. `saveToSentItems` omitido = true.

**Webhook entrante (change notifications):** `POST /subscriptions`

```json
{"changeType":"created,updated",
 "notificationUrl":"https://tu-dominio/api/graph/webhook",
 "lifecycleNotificationUrl":"https://tu-dominio/api/graph/lifecycle",
 "resource":"/me/mailFolders('Inbox')/messages",
 "expirationDateTime":"2026-11-27T18:23:45.9356913Z",
 "clientState":"valor-secreto",
 "latestSupportedTlsVersion":"v1_2"}
```

- **Validación del endpoint:** Graph envía `POST {notificationUrl}?validationToken=<opaque>` con `Content-Type: text/plain`; responder **200 text/plain con el token exacto** en ~10 s. Si falla, el `POST /subscriptions` devuelve 400.
- **Notificaciones:** `changeNotificationCollection` → `value[]` con `{subscriptionId, changeType, resource, resourceData:{id,...}, clientState, tenantId, subscriptionExpirationDateTime}`. **Verificar `clientState`** contra el secreto guardado (no hay HMAC). `lifecycleEvent` (`missed`, `subscriptionRemoved`, `reauthorizationRequired`) llega por `lifecycleNotificationUrl`. Si el token de validación expira, Graph reintenta hasta 4 h; renovar la suscripción también refresca el token.
- **Renovación:** `PATCH /subscriptions/{id}` con nueva `expirationDateTime`; no hay auto-renew. Tope según recurso: mensajes/calendario/contactos de Outlook ≈ **10,080 min (<7 días)**; con `includeResourceData: true` ≈ **1,440 min (<24 h)** (confirmar el valor vigente en la referencia de `subscription` porque puede cambiar). Suscripciones duplicadas (`changeType`+`resource`) → 409.

**Variables sugeridas:** `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET` (o certificado), `MS_GRAPH_CLIENT_STATE`, `MS_GRAPH_SUBSCRIPTION_ID`, `MS_GRAPH_WEBHOOK_URL`.

**Configuración y límites:** registrar app en Microsoft Entra, conceder `Mail.Send` (admin consent si es application), URL de notificación HTTPS pública. No disponible en Entra External ID / Azure AD B2C. Throttling: global 130,000 peticiones/10 s por app; subscription service 2,000 escrituras/20 s por app (500 por tenant). La entrega está sujeta a límites de Exchange Online.

Refs: https://learn.microsoft.com/en-us/graph/api/user-sendmail · https://learn.microsoft.com/en-us/graph/api/subscription-post-subscriptions · https://learn.microsoft.com/en-us/graph/change-notifications-delivery-webhooks · https://learn.microsoft.com/en-us/graph/api/resources/subscription · https://learn.microsoft.com/en-us/graph/throttling-limits

---

## 7. Twilio (SMS y Voice)

### SMS / Messaging

**Base URL:** `https://api.twilio.com/2010-04-01/Accounts/{AccountSid}` · **Auth:** HTTP Basic `AccountSid:AuthToken`.

**Enviar texto:** `POST /Messages.json`, parámetros form `To`, `From` (o `MessagingServiceSid`) y `Body`.

```bash
curl -X POST "https://api.twilio.com/2010-04-01/Accounts/AC.../Messages.json" \
  -u "$TWILIO_ACCOUNT_SID:$TWILIO_AUTH_TOKEN" \
  -d "To=+15558675310" -d "From=+14017122661" --data-urlencode "Body=Hola desde SMS"
```

Alternativa para volumen: Bulk Messaging API `POST https://comms.twilio.com/v1/Messages` con JSON (`from`, `to[]`, `content.text`), auth con API Key SID/secret; hasta 10,000 destinatarios por llamada.

**Webhook entrante:** al recibir SMS, Twilio envía `POST application/x-www-form-urlencoded` con `MessageSid`, `AccountSid`, `From`, `To`, `Body` (≤1600 chars), `NumMedia`, `NumSegments`, `MessagingServiceSid`. La respuesta debe ser **TwiML**: `<Response><Message>...</Message></Response>`. Status callbacks informan del estado (responder 200).

**Voice:** initiating outbound call = `POST https://api.twilio.com/2010-04-01/Accounts/{AccountSid}/Calls.json` con `To`, `From`, `Url` (TwiML) o `ApplicationSid`. Llamada entrante = webhook configurado en el número con `CallSid`, `From`, `To`, `CallStatus`, `Direction`; responder **TwiML for Voice** (`<Response><Say>...</Say></Response>`).

**Firma:** cabecera `X-Twilio-Signature` = Base64(HMAC-**SHA1** de URL completa + parámetros ordenados alfabéticamente, con `AuthToken` como clave). Usar los helpers del SDK: `validateRequest(authToken, signature, url, params)` para form-urlencoded y `validateRequestWithBody(...)` para JSON (Twilio añade `bodySHA256` como query param). **No implementar el HMAC a mano**; pasar siempre todos los parámetros recibidos y la URL exacta (incluidos query params codificados). HTTPS obligatorio.

**Variables sugeridas:** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_MESSAGING_SERVICE_SID`, `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET`, `TWILIO_SMS_WEBHOOK_URL`, `TWILIO_VOICE_WEBHOOK_URL`, `TWILIO_STATUS_CALLBACK_URL`.

**Configuración y límites:** comprar/verificar número, configurar Messaging Service y webhooks en Console (o vía IncomingPhoneNumber API); registro **A2P 10DLC** (US) y manejo de opt-out (STOP/START). Llamadas REST: **1 CPS por defecto** (hasta 5 con Business Profile aprobado); las entrantes y `<Dial>` no cuentan para CPS. Twilio añade parámetros sin avisar: el validador debe tolerar conjuntos cambiantes.

Refs: https://www.twilio.com/docs/messaging/api · https://www.twilio.com/docs/messaging/guides/webhook-request · https://www.twilio.com/docs/usage/webhooks/webhooks-security · https://www.twilio.com/docs/voice/api/call-resource · https://www.twilio.com/docs/usage/webhooks/voice-webhooks

---

## 8. LINE Messaging API

**Base URL:** `https://api.line.me/v2/bot` · **Auth:** `Authorization: Bearer <CHANNEL_ACCESS_TOKEN>`

**Enviar texto:** `POST /v2/bot/message/reply` (respuesta a un `replyToken`, un solo uso, validez corta) o `POST /v2/bot/message/push` (en cualquier momento, bajo ciertas condiciones).

```bash
curl -X POST "https://api.line.me/v2/bot/message/reply" \
  -H 'Content-Type: application/json' -H 'Authorization: Bearer <TOKEN>' \
  -d '{"replyToken":"nHuyWiB7yP5Zw52FIkcQobQuGDXCTA",
       "messages":[{"type":"text","text":"Hola desde LINE"}]}'

curl -X POST "https://api.line.me/v2/bot/message/push" \
  -H 'Content-Type: application/json' -H 'Authorization: Bearer <TOKEN>' \
  -d '{"to":"U4af4980629...","messages":[{"type":"text","text":"Hola"}]}'
```

`messages` admite 1–5 objetos. Cabecera opcional `X-Line-Retry-Key` (UUID) para idempotencia en push/multicast. Respuesta 200 `{}` (o `{"sentMessages":[{"id":...}]}`).

**Webhook entrante:** `POST` al Webhook URL configurado; body JSON `{"destination":"U<32hex>","events":[{"type":"message","replyToken":"...","source":{"type":"user","userId":"U..."},"timestamp":...,"message":{"id":...,"type":"text","text":"..."}}]}`. `destination` es el user ID del bot. El array `events` puede venir vacío como prueba de comunicación.
- **Firma:** `x-line-signature` = Base64(HMAC-**SHA256** del **raw body** con el `CHANNEL_SECRET`). Verificar **antes** de parsear/deserializar: no modificar bytes ni escapar caracteres; codificación UTF-8 obligatoria. Usar el helper del SDK oficial si es posible.
- LINE **no publica sus IPs**: la firma es el único mecanismo de autenticación (no filtrar por IP). Responder 200 pronto y procesar en async; se recomienda no bloquear el handler.

**Variables sugeridas:** `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_CHANNEL_SECRET`, `LINE_BOT_USER_ID` (`destination`), `LINE_WEBHOOK_URL`.

**Configuración y límites:** crear provider + canal Messaging API en LINE Developers Console; emitir channel access token (recomendado **v2.1 con expiración configurada** o stateless); configurar Webhook URL HTTPS con certificado de CA pública (no self-signed), pulsar **Verify** y activar **Use webhook**; agregar el LINE Official Account como amigo para probar.
- Push permitido solo a: usuarios que agregaron el OA, chats donde está el bot, o usuarios que escribieron en los últimos **7 días** en chat 1:1.
- Cuotas de mensajes (`GET /v2/bot/message/quota`) y rate limits por endpoint; el `replyToken` caduca y es de un solo uso.

Refs: https://developers.line.biz/en/docs/messaging-api/overview · https://developers.line.biz/en/docs/messaging-api/building-bot · https://developers.line.biz/en/docs/messaging-api/sending-messages · https://developers.line.biz/en/docs/messaging-api/verify-webhook-signature · https://developers.line.biz/en/reference/messaging-api

---

## Vercel: recomendaciones prácticas

### Restricciones reales (2026)

| Tema | Límite / comportamiento |
|---|---|
| Functions (Fluid compute, default desde 23-04-2025) | Hobby: **300 s** default y máx. Pro/Enterprise: 300 s default, **800 s** máx.; **1800 s (30 min) en beta** solo con runtimes soportados, configuración por función y Secure Compute/Static IPs. Exceso → 504 `FUNCTION_INVOCATION_TIMEOUT`. `waitUntil`/`after()` **no extienden** el timeout. Para trabajos muy largos: **Vercel Workflows** (pausar/reanudar con estado, minutos a meses). |
| Edge runtime | Debe **empezar** a responder en 25 s; puede hacer streaming hasta 300 s. Body de request/response **4.5 MB**. |
| Sistema de archivos | **Solo lectura**, excepto `/tmp` (scratch writable hasta **500 MB**). No hay almacenamiento persistente local. Proxied request timeout: 120 s. |
| WebSockets | **Beta pública** desde 22-06-2026 (Python 23-07-2026), todos los planes, requiere Fluid. La conexión queda **fijada a una instancia**; al reconectar puede caer en otra; se cierra al llegar a `maxDuration`. Estado/presencia/fan-out deben vivir en un store externo. |
| Cron Jobs (legacy) | Máx. 100 por proyecto. Hobby: **1 vez al día** y precisión ±59 min; Pro/Enterprise: **1 vez por minuto**, precisión por minuto. Solo UTC, sin `MON`/`JAN`, no se pueden combinar day-of-month y day-of-week. `GET` con `x-vercel-cron-schedule` y `Authorization: Bearer $CRON_SECRET`; **no hay reintentos automáticos**. |
| Schedules (reemplazo de Cron Jobs) | Hobby: máx. **cada 15 min** con jitter fijo de 15 min, 100 schedules estáticos/deploy, 500 dinámicos y 5,000 ejecuciones por periodo; Pro/Enterprise: cada minuto, jitter 1–15 min, timezones, targets de función/queue/topic. Payload 16 KB. Las ejecuciones consumen límites de Functions. |

### Decisiones concretas para este CRM

1. **Ingesta de webhooks = Functions HTTP cortas.** No deben superar ~5 s: verificar firma sobre el **raw body** (`request.text()` antes de parsear), responder 200/204 y encolar el trabajo. Meta reintenta hasta 7 días, Telegram reintenta, Twilio y LINE también: **deduplicar** por `message.id` / `message.mid` / `MessageSid` / update id en Redis o con un `UNIQUE` en Postgres. Los bodies de WhatsApp (≤3 MB) caben bajo el límite de 4.5 MB.
2. **No procesar en `waitUntil`/`after()`**: no prolongan el timeout. Usar **Vercel Queues** o **Upstash QStash** para trabajos duraderos con reintentos; el consumidor escribe el resultado y el layer WebSocket/SSE lo reparte.
3. **Tareas programadas:** las renovaciones diarias de Gmail `watch` y Graph `subscription` caben en un Cron Job de Hobby (1/día), pero el jitter de ±1 h es riesgoso para Graph si se usan notificaciones con `resourceData` (~24 h de validez): ahí migrar a **Schedules** (Pro, cada hora) o a un scheduler externo. Cron no reintenta → implementar idempotencia y alertas. Proteger con `CRON_SECRET`.
4. **Persistencia:** **Neon** vía integración nativa de Vercel Marketplace (inyecta `DATABASE_URL` poolada, `DATABASE_URL_UNPOOLED`, `PGHOST`, etc.); con Fluid compute, Neon recomienda **TCP + node-postgres con pool** y `attachDatabasePool` (el driver HTTP `@neondatabase/serverless` es para serverless clásico). Alternativa **Supabase** si además se quiere Auth/Storage/Realtime: `supabase-js` (REST con pooler integrado) o el **transaction pooler** con `?workaround=supabase-pooler.vercel`. Desplegar la DB en la región más cercana a la Function (default `iad1`).
5. **Estado efímero / idempotencia / rate limiting:** **Upstash Redis** del Marketplace (inyecta `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`, cliente `Redis.fromEnv()`). Guía oficial de Vercel: chat + historial → **Redis Streams**; presencia/rosters → **sorted set + pub/sub**; backend fan-out → **Vercel Queues**; lecturas de config → Global Config.
6. **Tiempo real en la UI del agente:** empezar con **SSE** para respuestas unidireccionales o con los **WebSockets nativos de Vercel** (beta) para chat bidireccional; recordar que la conexión muere a los 300/800 s y que dos clientes pueden estar en instancias distintas. Para escalar, **Upstash Realtime** (sobre Redis Streams, exactly-once, reconexión automática antes del timeout, replay de mensajes perdidos) o un proveedor gestionado con Marketplace: **Pusher**, **Ably**, **Supabase Realtime** (Broadcast/Presence/Postgres Changes), Liveblocks. Elegir gestionado cuando el fan-out es alto o se necesitan garantías de entrega/reconexión sin mantener infraestructura propia.
7. **Credenciales y despliegue:** todos los tokens en Environment Variables de Vercel por entorno (Production/Preview/Development), nunca en el repo; rotar tokens de Meta/Telegram/LINE/Twilio y usar `CRON_SECRET`. Los webhooks de Meta/Twilio/LINE exigen HTTPS con certificado válido: las URLs `*.vercel.app` y dominios custom cumplen esto.

### Documentación oficial citada (Vercel y alternativas)

- https://vercel.com/docs/functions/limitations
- https://vercel.com/docs/functions/configuring-functions/duration
- https://vercel.com/docs/functions/runtimes (filesystem read-only + `/tmp` 500 MB)
- https://vercel.com/docs/limits
- https://vercel.com/docs/functions/websockets
- https://vercel.com/kb/guide/do-vercel-serverless-functions-support-websocket-connections
- https://vercel.com/docs/cron-jobs · https://vercel.com/docs/cron-jobs/usage-and-pricing · https://vercel.com/docs/cron-jobs/manage-cron-jobs
- https://vercel.com/docs/schedules/limits · https://vercel.com/docs/schedules/configuration · https://vercel.com/docs/schedules/migrate-from-cron-jobs
- https://vercel.com/docs/concepts/solutions/realtime (guía pub/sub: Redis Streams, presence, managed providers)
- https://vercel.com/docs/marketplace-storage
- https://neon.com/docs/guides/vercel-connection-methods · https://neon.com/docs/guides/vercel-managed-integration
- https://supabase.com/docs/guides/database/connecting-to-postgres/serverless-drivers · https://supabase.com/docs/guides/realtime
- https://upstash.com/docs/redis/howto/vercelintegration · https://upstash.com/docs/realtime/features/serverless
- https://vercel.com/docs/workflows (trabajo sin límite de duración)
