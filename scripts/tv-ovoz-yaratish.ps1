<#
  TV ovozli e'lonlari (UzbekVoice, Lola ovozi): 1..100
    23 -> "Yigirma uchinchi navbat egasi, qabulga keling."
  Python kerak emas — Windows PowerShell'da ishlaydi.

  Ishga tushirish (loyiha papkasida):
    $env:UZBEKVOICE_API_KEY="kalit"
    powershell -ExecutionPolicy Bypass -File scripts\tv-ovoz-yaratish.ps1 -Faqat 23   # sinov
    powershell -ExecutionPolicy Bypass -File scripts\tv-ovoz-yaratish.ps1             # hammasi
#>
param(
  [int]$Faqat = 0,
  [string]$Ovoz = "lola",
  [string]$Kalit = $env:UZBEKVOICE_API_KEY,
  [string]$Endpoint = "https://uzbekvoice.ai/api/v1/tts",
  [switch]$Korsat
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$apo = [char]0x02BB  # oʻ, gʻ uchun belgi
$birlik = @("", "bir", "ikki", "uch", "to${apo}rt", "besh", "olti", "yetti", "sakkiz", "to${apo}qqiz")
$onlik  = @("", "o${apo}n", "yigirma", "o${apo}ttiz", "qirq", "ellik", "oltmish", "yetmish", "sakson", "to${apo}qson")

function Soz([int]$n) {
  if ($n -eq 100) { return "yuz" }
  return (@($onlik[[math]::Floor($n / 10)], $birlik[$n % 10]) | Where-Object { $_ }) -join " "
}

function Tartib([int]$n) {
  $words = @((Soz $n) -split " ")
  $last = $words[-1]
  if ($last -eq "ellik") { $last = "ellig" }
  if ($last -match "[aeiou$apo]$") { $last += "nchi" } else { $last += "inchi" }
  $words[-1] = $last
  return $words -join " "
}

function Jumla([int]$n) {
  $t = "$(Tartib $n) navbat egasi, qabulga keling."
  return $t.Substring(0, 1).ToUpper() + $t.Substring(1)
}

function Find-Url($obj) {
  if ($null -eq $obj) { return $null }
  if ($obj -is [string]) { if ($obj -match "^https?://") { return $obj } else { return $null } }
  if ($obj -is [System.Collections.IEnumerable] -and -not ($obj -is [string]) -and -not ($obj -is [pscustomobject])) {
    foreach ($v in $obj) { $u = Find-Url $v; if ($u) { return $u } }
    return $null
  }
  if ($obj -is [pscustomobject]) {
    foreach ($k in @("url", "audio_url", "audio", "file", "file_url", "link", "result", "data")) {
      if ($obj.PSObject.Properties.Name -contains $k) { $u = Find-Url $obj.$k; if ($u) { return $u } }
    }
    foreach ($p in $obj.PSObject.Properties) { $u = Find-Url $p.Value; if ($u) { return $u } }
  }
  return $null
}

$root = Split-Path -Parent $PSScriptRoot
$papka = Join-Path $root "frontend\public\sounds\uz"
New-Item -ItemType Directory -Force -Path $papka | Out-Null
$raqamlar = if ($Faqat -gt 0) { @($Faqat) } else { 1..100 }

if ($Korsat) { foreach ($n in $raqamlar) { "{0,3}  {1}" -f $n, (Jumla $n) }; exit 0 }
if (-not $Kalit) { Write-Host "API kalit yo'q: `$env:UZBEKVOICE_API_KEY=`"kalit`"" -ForegroundColor Red; exit 1 }

$xato = 0
foreach ($n in $raqamlar) {
  $text = Jumla $n
  try {
    $body = @{ text = $text; model = $Ovoz; blocking = "true"; webhook_notification_url = "" } | ConvertTo-Json -Compress
    $bytes = [Text.Encoding]::UTF8.GetBytes($body)
    $resp = Invoke-WebRequest -Uri $Endpoint -Method Post -Body $bytes -ContentType "application/json; charset=utf-8" -Headers @{ Authorization = $Kalit } -UseBasicParsing -TimeoutSec 180
    $ctype = [string]$resp.Headers["Content-Type"]
    if ($ctype -like "audio/*") {
      $ext = if ($ctype -like "*wav*") { "wav" } else { "mp3" }
      $out = Join-Path $papka "$n.$ext"
      [IO.File]::WriteAllBytes($out, $resp.Content)
    } else {
      $json = [Text.Encoding]::UTF8.GetString($resp.RawContentStream.ToArray()) | ConvertFrom-Json
      $url = Find-Url $json
      if (-not $url) { throw "Javobda audio havolasi yo'q: $([Text.Encoding]::UTF8.GetString($resp.RawContentStream.ToArray()))" }
      $ext = if (($url -split "\?")[0].ToLower().EndsWith(".wav")) { "wav" } else { "mp3" }
      $out = Join-Path $papka "$n.$ext"
      Invoke-WebRequest -Uri $url -OutFile $out -UseBasicParsing -TimeoutSec 180
    }
    $other = Join-Path $papka ("$n." + $(if ($ext -eq "mp3") { "wav" } else { "mp3" }))
    if (Test-Path $other) { Remove-Item $other }
    "{0,3}  {1,-8} {2}" -f $n, "$n.$ext", $text
  } catch {
    $xato++
    $detail = $_.Exception.Message
    if ($_.Exception.Response) {
      try { $sr = New-Object IO.StreamReader($_.Exception.Response.GetResponseStream()); $detail += " | " + $sr.ReadToEnd() } catch {}
    }
    "{0,3}  XATO: {1}" -f $n, $detail
    if ($Faqat -gt 0 -or $xato -ge 3) { "TO'XTATILDI"; exit 1 }
  }
}
"TAYYOR: $papka"
