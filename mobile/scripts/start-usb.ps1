# USB: celular conectado por cabo USB com Depuracao USB ativa
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  ASCENDRA - Modo USB (mais confiavel)" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$adb = Get-Command adb -ErrorAction SilentlyContinue
if (-not $adb) {
  Write-Host "ADB nao encontrado." -ForegroundColor Red
  Write-Host "Instale Android Platform Tools ou Android Studio." -ForegroundColor Yellow
  Write-Host "Alternativa: npm run start:tunnel" -ForegroundColor Yellow
  exit 1
}

adb devices
Write-Host "Redirecionando portas USB..." -ForegroundColor Green
adb reverse tcp:8081 tcp:8081
adb reverse tcp:4000 tcp:4000
adb reverse tcp:19000 tcp:19000
adb reverse tcp:19001 tcp:19001

Write-Host ""
Write-Host "No Expo Go, use o QR Code ou abra: exp://localhost:8081" -ForegroundColor Green
Write-Host "API no celular: localhost:4000 (redirecionada para o PC)." -ForegroundColor Green
Write-Host ""

npx expo start --localhost -c @args
