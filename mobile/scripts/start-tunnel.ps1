# Tunnel: funciona mesmo com VPN ou redes diferentes (mais lento)
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  ASCENDRA - Modo TUNNEL" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Use quando Wi-Fi nao conecta." -ForegroundColor Yellow
Write-Host "Escaneie o QR Code que aparecer abaixo." -ForegroundColor Yellow
Write-Host ""

npx expo start --tunnel -c @args
