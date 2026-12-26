param(
    [ValidatePattern('^[1-9]\d{0,15}$')]
    [string]$ChatId
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$mossUrl = 'https://moss-five-ecru.vercel.app'
$mossWebhook = "$mossUrl/api/telegram"

function Read-MossSecret([string]$Prompt) {
    $secure = Read-Host $Prompt -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer).Trim() }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        $secure.Dispose()
    }
}

function New-MossCode([int]$Size) {
    $bytes = New-Object byte[] $Size
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $random.GetBytes($bytes) }
    finally { $random.Dispose() }
    [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
}

function Invoke-MossTelegram([string]$Method, [hashtable]$Payload) {
    try {
        $respuesta = Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$mossBotToken/$Method" `
            -ContentType 'application/json' -Body ($Payload | ConvertTo-Json -Compress -Depth 5) -TimeoutSec 22
        if ($respuesta.ok) { return $respuesta.result }
    } catch {
        # El URL de la API contiene el token. Conservamos un mensaje sin credenciales.
    }
    throw "Telegram no pudo completar $Method. Verifica el token y que el bot pueda recibir mensajes."
}

$mossBotToken = Read-MossSecret 'Pega el token de BotFather (la entrada queda oculta)'
if ($mossBotToken -notmatch '^\d+:[A-Za-z0-9_-]+$') { throw 'El token no tiene el formato de BotFather.' }
$bot = Invoke-MossTelegram 'getMe' @{}
$webhook = Invoke-MossTelegram 'getWebhookInfo' @{}
if ($webhook.url -and $webhook.url -ne $mossWebhook) {
    throw 'Este bot ya está conectado a otro servicio. Usa un bot dedicado a MOSS.'
}

if (-not $ChatId) {
    if ($webhook.url) {
        throw 'MOSS ya tiene un webhook para este bot. Puedes repetir la configuración pasando -ChatId con el ID privado registrado en Vercel.'
    }
    $codigo = New-MossCode 8
    Write-Host "Abre https://t.me/$($bot.username), pulsa Iniciar y envía en ese chat:"
    Write-Host "/vincular $codigo"
    $offset = 0
    $limite = [DateTime]::UtcNow.AddMinutes(3)
    while (-not $ChatId -and [DateTime]::UtcNow -lt $limite) {
        $updates = Invoke-MossTelegram 'getUpdates' @{ offset = $offset; timeout = 10; allowed_updates = @('message') }
        foreach ($update in $updates) {
            $offset = [long]$update.update_id + 1
            $message = $update.message
            if ($message.chat.type -eq 'private' -and $message.from.id -eq $message.chat.id -and
                $message.text -ceq "/vincular $codigo") {
                $ChatId = [string]$message.chat.id
                break
            }
        }
    }
    if (-not $ChatId) { throw 'No llegó el mensaje de vinculación. Ejecuta de nuevo este script para generar otro código.' }
}

Write-Host ''
Write-Host 'Abre https://vercel.com/moss-45e9/moss/settings/environment-variables y guarda en Production:'
Write-Host 'MOSS_TELEGRAM_TOKEN = el token original de BotFather.'
Write-Host "MOSS_TELEGRAM_CHAT_ID = $ChatId"
$yaTieneCron = Read-Host 'Si ya existe CRON_SECRET en Vercel, escribe S. Si aún no existe, pulsa Enter'
if ($yaTieneCron -match '^[sS]$') {
    $mossCronSecret = Read-MossSecret 'Introduce el CRON_SECRET existente'
} else {
    $mossCronSecret = New-MossCode 32
    Write-Host "CRON_SECRET = $mossCronSecret"
}
if (-not $mossCronSecret) { throw 'Necesitas un CRON_SECRET para verificar el envío.' }

Write-Host 'En Vercel, vuelve a desplegar en Production y espera a que el despliegue quede listo.'
$null = Read-Host 'Después pulsa Enter aquí para enviar el primer reporte y activar las consultas'
try {
    $respuesta = Invoke-WebRequest -UseBasicParsing -Uri "$mossWebhook/reporte-diario" `
        -Method Get -Headers @{ Authorization = "Bearer $mossCronSecret" } -TimeoutSec 55
    if ($respuesta.StatusCode -ne 204) { throw 'Respuesta inesperada.' }
} catch {
    throw 'El reporte de prueba no se confirmó. Verifica las tres variables de Production, la llave de Supabase de MOSS y que el despliegue esté listo. Abre Telegram antes de reintentar por si el envío sí llegó.'
}

$hmac = New-Object Security.Cryptography.HMACSHA256
try {
    $hmac.Key = [Text.Encoding]::UTF8.GetBytes($mossBotToken)
    $digest = $hmac.ComputeHash([Text.Encoding]::UTF8.GetBytes('moss-telegram-webhook-v1'))
    $secretWebhook = [BitConverter]::ToString($digest).Replace('-', '').ToLowerInvariant()
} finally { $hmac.Dispose() }

$null = Invoke-MossTelegram 'setWebhook' @{ url = $mossWebhook; secret_token = $secretWebhook; allowed_updates = @('message') }
$null = Invoke-MossTelegram 'setMyCommands' @{ commands = @(
    @{ command = 'reporte'; description = 'Resumen diario de MOSS' },
    @{ command = 'vencimientos'; description = 'Matrices y clientes vigentes de hoy y mañana' },
    @{ command = 'liberar'; description = 'Matrices con clientes por vencer y accesos por revocar' },
    @{ command = 'claves'; description = 'Contraseñas por cambiar y cupos que se liberan' },
    @{ command = 'ventas'; description = 'Ventas de hoy, ayer, semana o mes' },
    @{ command = 'pagos'; description = 'Pagos pendientes' },
    @{ command = 'codigos'; description = 'Pedidos de código 2FA' },
    @{ command = 'seguridad'; description = 'Intentos fallidos y accesos' },
    @{ command = 'ayuda'; description = 'Lista de comandos' },
    @{ command = 'help'; description = 'Lista de comandos' }
) }
Write-Host "Reporte de prueba confirmado. Escribe /ayuda en el chat privado con @$($bot.username)."
