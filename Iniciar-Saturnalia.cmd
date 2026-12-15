@echo off
setlocal
cd /d "%~dp0"
where npm.cmd >nul 2>&1 || (echo Instala Node.js 24 LTS y vuelve a abrir este archivo. & pause & exit /b 1)
if not exist node_modules\.bin\vite.cmd (
  call npm.cmd ci --include=dev
  if errorlevel 1 (pause & exit /b 1)
)
echo Abre la direccion Wi-Fi que se muestra con /host para conectar los celulares.
call npm.cmd run local
if errorlevel 1 pause
