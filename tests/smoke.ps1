# Prueba funcional real contra la app en http://localhost:3101
# Requiere: npm run dev -- -p 3101 y node tests/mock-n8n.js
$ErrorActionPreference = 'Stop'
$base = 'http://localhost:3101'
$results = @()
Remove-Item (Join-Path $PSScriptRoot 'mock-n8n-last.json') -Force -ErrorAction SilentlyContinue

function Call-Api {
  param(
    [string]$Method, [string]$Url, [object]$Body = $null,
    $Session = $null, [hashtable]$Headers = @{}
  )
  $json = if ($Body -is [string]) { $Body } elseif ($null -ne $Body) { $Body | ConvertTo-Json -Depth 8 -Compress } else { $null }
  try {
    $args = @{ Method = $Method; Uri = $Url; ContentType = 'application/json'; ErrorAction = 'Stop' }
    if ($null -ne $Body) { $args.Body = $json }
    if ($null -ne $Session) { $args.WebSession = $Session }
    if ($Headers.Count -gt 0) { $args.Headers = $Headers }
    $r = Invoke-RestMethod @args
    return [pscustomobject]@{ Status = 200; Data = $r.data }
  } catch {
    $resp = $_.Exception.Response
    if ($null -ne $resp) {
      $code = [int]$resp.StatusCode
      $reader = New-Object System.IO.StreamReader($resp.GetResponseStream())
      $text = $reader.ReadToEnd()
      return [pscustomobject]@{ Status = $code; Data = $text }
    }
    return [pscustomobject]@{ Status = 0; Data = $_.Exception.Message }
  }
}

function Check {
  param([string]$Name, [bool]$Ok, [string]$Detail = '')
  $script:results += [pscustomobject]@{ Prueba = $Name; Resultado = $(if ($Ok) { 'APROBADA' } else { 'FALLIDA' }); Detalle = $Detail }
  Write-Output ("{0}: {1} {2}" -f $(if ($Ok) { 'PASS' } else { 'FAIL' }), $Name, $Detail)
}

# 1. Salud
$h = Call-Api 'GET' "$base/api/health"
Check 'Health' ($h.Status -eq 200 -and $h.Data.status -eq 'ok') "status=$($h.Data.status)"

# 2. Acceso no autorizado
$unauth = Call-Api 'GET' "$base/api/contacts"
Check 'Acceso no autorizado rechazado' ($unauth.Status -eq 401 -or $unauth.Status -eq 307 -or $unauth.Status -eq 302) "HTTP $($unauth.Status)"

# 3. Login
$session = $null
$login = Call-Api 'POST' "$base/api/auth/login" @{ email = 'admin@conversa.local'; password = 'admin123' } $session
# Invoke-RestMethod con -SessionVariable no se puede desde la función; repetimos con sesión real
$loginRaw = Invoke-RestMethod -Method Post -Uri "$base/api/auth/login" -ContentType 'application/json' -Body '{"email":"admin@conversa.local","password":"admin123"}' -SessionVariable session
Check 'Login' ($loginRaw.data.ok -eq $true) 'admin@conversa.local'

# 4. Dashboard con métricas reales
$dash = Call-Api 'GET' "$base/api/dashboard/overview" -Session $session
Check 'Dashboard real' ($dash.Status -eq 200 -and $null -ne $dash.Data.totals) "contactos=$($dash.Data.totals.contacts)"

# 5. Crear contacto ficticio
$stamp = Get-Date -Format 'yyyyMMddHHmmss'
$email = "cliente.$stamp@ejemplo.ficticio"
$new = Call-Api 'POST' "$base/api/contacts" @{ name = 'Cliente Prueba E1598'; email = $email; phone = '+5200000000001'; notes = 'Dato ficticio para prueba' } $session
$contactId = $new.Data.id
Check 'Crear contacto' (($new.Status -eq 200 -or $new.Status -eq 201) -and $contactId) "id=$contactId"

# 6. Editar contacto + atributos personalizados
$edit = Call-Api 'PATCH' "$base/api/contacts/$contactId" @{ notes = 'Editado en smoke test'; customAttributes = @{ origen = 'smoke'; Grupo = 'E1598' } } $session
$verify = Call-Api 'GET' "$base/api/contacts/$contactId" -Session $session
$notesOk = $verify.Data.notes -eq 'Editado en smoke test'
Check 'Editar contacto y persistir' ($edit.Status -eq 200 -and $notesOk) "notes=$($verify.Data.notes)"

# 7. Etiquetas
$tag = Call-Api 'POST' "$base/api/tags" @{ name = "Smoke-$stamp"; color = '#0866FF' } $session
$tagId = $tag.Data.id
Check 'Crear etiqueta' (($tag.Status -eq 200 -or $tag.Status -eq 201) -and $tagId) "id=$tagId"

# 8. Conversación y modo humano
$convs = Call-Api 'GET' "$base/api/conversations" -Session $session
$convId = $convs.Data.items[0].id
$human = Call-Api 'PATCH' "$base/api/conversations/$convId" @{ mode = 'HUMAN' } $session
Check 'Modo humano' ($human.Status -eq 200 -and $human.Data.mode -eq 'HUMAN') "mode=$($human.Data.mode)"

# 9. En modo humano, n8n NO puede responder (423)
$replyInHuman = Call-Api 'POST' "$base/api/conversations/$convId/messages" @{ body = 'Respuesta automatica bloqueada'; origin = 'API' } $session
Check 'Bloqueo de respuesta automática en modo humano' ($replyInHuman.Status -eq 423) "HTTP $($replyInHuman.Status)"

# 10. Respuesta manual permitida
$manual = Call-Api 'POST' "$base/api/conversations/$convId/messages" @{ body = 'Respuesta manual del operador'; origin = 'HUMAN'; isInternal = $false } $session
Check 'Respuesta manual' ($manual.Status -eq 200) "id=$($manual.Data.id)"

# 11. Volver a automático
$auto = Call-Api 'PATCH' "$base/api/conversations/$convId" @{ mode = 'AUTOMATIC' } $session
Check 'Volver a automático' ($auto.Status -eq 200 -and $auto.Data.mode -eq 'AUTOMATIC') ''

# 12. Suscripción de webhook saliente
$sub = Call-Api 'POST' "$base/api/webhook-subscriptions" @{ name = "n8n smoke $stamp"; url = "http://localhost:3102/crm-$stamp"; events = @('message.created'); enabled = $true } $session
$subSecret = $sub.Data.secret
Check 'Crear suscripción n8n' ((($sub.Status -eq 200 -or $sub.Status -eq 201) -and $subSecret)) 'secreto devuelto una vez'

# 13. API key para n8n
$key = Call-Api 'POST' "$base/api/api-keys" @{ name = "n8n smoke $stamp"; scopes = @('webhook') } $session
$apiToken = $key.Data.token
Check 'Crear API key' ((($key.Status -eq 200 -or $key.Status -eq 201) -and $apiToken.StartsWith('cw_live_'))) 'token cw_live_*'

# 14. Webhook entrante de Telegram (modo demo)
$updateId = Get-Random -Minimum 10000000 -Maximum 99999999
$messageId = $updateId
$payload = @{ update_id = $updateId; message = @{ message_id = $messageId; from = @{ id = 777001; first_name = 'Cliente Ficticio' }; chat = @{ id = 777001 }; text = 'Hola, quisiera una cotizacion' } }
$hook = Call-Api 'POST' "$base/api/webhooks/telegram?token=demo-telegram-token" $payload
Check 'Webhook Telegram' ($hook.Status -eq 200 -and $hook.Data.processed -ge 1) "processed=$($hook.Data.processed)"

# 15. Reenvío del mismo update no duplica
$hook2 = Call-Api 'POST' "$base/api/webhooks/telegram?token=demo-telegram-token" $payload
Check 'Idempotencia webhook' ($hook2.Status -eq 200 -and $hook2.Data.processed -eq 0) "processed=$($hook2.Data.processed)"

# 16. Procesar cola para entregar webhook a n8n
$jobs = Call-Api 'POST' "$base/api/jobs/process" -Session $session
Check 'Worker de jobs' ($jobs.Status -eq 200) "processed=$($jobs.Data.processed)"

# 17. Verificar payload recibido por el mock de n8n
Start-Sleep -Seconds 1
$mockFile = Join-Path $PSScriptRoot 'mock-n8n-last.json'
if (Test-Path $mockFile) {
  $captured = Get-Content $mockFile -Raw | ConvertFrom-Json
  $event = $captured.body
  $sigOk = $captured.headers.'x-conversa-signature' -like 'sha256=*'
  Check 'Webhook hacia n8n con firma' ($event.event -eq 'message.created' -and $sigOk -and $event.content -eq 'Hola, quisiera una cotizacion') "event=$($event.event)"
  $eventId = $event.event_id
  $n8nConvId = $event.conversation_id
} else {
  Check 'Webhook hacia n8n con firma' $false 'no se recibió evento'
  $eventId = ''; $n8nConvId = ''
}

# 18. n8n responde al CRM (HMAC + API key)
if ($eventId -and $n8nConvId) {
  $respBody = @{ event_id = $eventId; conversation_id = $n8nConvId; text = 'Hola, hemos recibido tu mensaje. Gracias por comunicarte con nosotros.' } | ConvertTo-Json -Depth 5 -Compress
  $secret = 'dev-n8n-webhook-secret'
  $hmacsha = New-Object System.Security.Cryptography.HMACSHA256
  $hmacsha.Key = [System.Text.Encoding]::UTF8.GetBytes($secret)
  $hashBytes = $hmacsha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($respBody))
  $hmac = 'sha256=' + ([System.BitConverter]::ToString($hashBytes)).Replace('-', '').ToLowerInvariant()
  $headers = @{ 'X-Conversa-Signature' = $hmac; 'Authorization' = "Bearer $apiToken" }
  $n8nResp = Call-Api 'POST' "$base/api/n8n/respond" $respBody $null $headers
  Check 'Respuesta desde n8n' ($n8nResp.Status -eq 200) "HTTP $($n8nResp.Status) $($n8nResp.Data)"

  # 19. Idempotencia de la respuesta
  $n8nDup = Call-Api 'POST' "$base/api/n8n/respond" $respBody $null $headers
  Check 'Idempotencia respuesta n8n' ($n8nDup.Status -eq 409) "HTTP $($n8nDup.Status)"
} else {
  Check 'Respuesta desde n8n' $false 'sin event_id'
  Check 'Idempotencia respuesta n8n' $false 'sin event_id'
}

# 20. Persistencia tras nueva sesión
$session2 = $null
Invoke-RestMethod -Method Post -Uri "$base/api/auth/login" -ContentType 'application/json' -Body '{"email":"admin@conversa.local","password":"admin123"}' -SessionVariable session2 | Out-Null
$after = Call-Api 'GET' "$base/api/contacts/$contactId" -Session $session2
Check 'Persistencia tras recarga' ($after.Status -eq 200 -and $after.Data.notes -eq 'Editado en smoke test') 'notas conservadas'

# 21.Logout
$logout = Call-Api 'POST' "$base/api/auth/logout" -Session $session2
Check 'Logout' ($logout.Status -eq 200) ''

$results | Format-Table -AutoSize | Out-String -Width 200
$failed = @($results | Where-Object Resultado -eq 'FALLIDA').Count
Write-Output "RESUMEN: $($results.Count) pruebas, $failed fallidas"
if ($failed -gt 0) { exit 1 }
