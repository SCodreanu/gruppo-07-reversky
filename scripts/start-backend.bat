@echo off
rem Avvia tutto il progetto con Docker Compose: database, Mailpit, engine, API e portale.
rem Uso: scripts\start-backend.bat        (in primo piano, Ctrl+C per fermare)
rem      scripts\start-backend.bat -d     (in background)
setlocal

docker info >nul 2>&1
if errorlevel 1 (
    echo [ERRORE] Docker non e' avviato. Apri Docker Desktop e riprova.
    exit /b 1
)

pushd "%~dp0.."
echo Avvio di database, engine, API e portale...
echo Portale su http://localhost:3000 - API su http://localhost:8080 - email su http://localhost:8025
docker compose up --build %*
set EXIT_CODE=%ERRORLEVEL%
popd

exit /b %EXIT_CODE%
