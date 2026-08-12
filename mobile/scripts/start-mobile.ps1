# Inicia o Expo usando o IP do Wi-Fi (ignora VPN como Radmin)
$wifiIp = (
  Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object {
    $_.IPAddress -like '192.168.*' -or
    $_.IPAddress -like '10.*' -or
    $_.IPAddress -like '172.16.*' -or
    $_.IPAddress -like '172.17.*' -or
    $_.IPAddress -like '172.18.*' -or
    $_.IPAddress -like '172.19.*' -or
    $_.IPAddress -like '172.2*.*' -or
    $_.IPAddress -like '172.30.*' -or
    $_.IPAddress -like '172.31.*'
  } |
  Where-Object { $_.IPAddress -notlike '127.*' } |
  Select-Object -First 1
).IPAddress

if (-not $wifiIp) {
  Write-Host "Nao encontrei IP de rede local. Use: npm run start:tunnel" -ForegroundColor Red
  exit 1
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  ASCENDRA - Modo celular (Wi-Fi)" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "IP usado pelo celular: $wifiIp" -ForegroundColor Green
Write-Host ""
Write-Host "Checklist:" -ForegroundColor Yellow
Write-Host "  1. Celular e PC na MESMA rede Wi-Fi"
Write-Host "  2. Desative VPN (Radmin, etc.) se possivel"
Write-Host "  3. Escaneie o QR Code no Expo Go SDK 56"
Write-Host ""

$env:REACT_NATIVE_PACKAGER_HOSTNAME = $wifiIp
npx expo start --lan -c @args
