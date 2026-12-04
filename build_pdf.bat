@echo off
setlocal EnableDelayedExpansion

REM ============================================================================
REM  HTML Presentation to PDF
REM  Konvertiert jede HTML-Praesentation (Slide-Deck oder Einzelseite) zu PDF.
REM  Usage: build_pdf.bat <input.html> [output.pdf]
REM ============================================================================

set "SCRIPT_DIR=%~dp0"
set "LOG=%SCRIPT_DIR%build_pdf.log"
echo. > "%LOG%"
call :log "=== build_pdf.bat gestartet: %DATE% %TIME% ==="

REM == Argumente pruefen ==
if "%~1"=="" (
    call :log "[FEHLER] Kein Input angegeben."
    echo.
    echo   Usage: build_pdf.bat ^<input.html^> [output.pdf]
    echo   Beispiel: build_pdf.bat meine_praesentation.html
    echo.
    goto :end
)

set "INPUT=%~f1"
call :log "Input: %INPUT%"

if not exist "%INPUT%" (
    call :log "[FEHLER] Datei nicht gefunden: %INPUT%"
    goto :end
)

REM == Node.js pruefen ==
where node >nul 2>&1
if errorlevel 1 (
    call :log "[FEHLER] Node.js nicht gefunden. Bitte installieren: https://nodejs.org"
    goto :end
)
for /f "tokens=*" %%v in ('node --version') do set "NODE_VER=%%v"
call :log "[OK] Node.js: %NODE_VER%"

REM == node_modules pruefen ==
if not exist "%SCRIPT_DIR%node_modules\playwright" (
    call :log "[FEHLER] playwright nicht installiert."
    call :log "         Loesung: cd %SCRIPT_DIR% && npm install"
    goto :end
)
if not exist "%SCRIPT_DIR%node_modules\pdf-lib" (
    call :log "[FEHLER] pdf-lib nicht installiert."
    call :log "         Loesung: cd %SCRIPT_DIR% && npm install"
    goto :end
)
call :log "[OK] Dependencies vorhanden (playwright, pdf-lib)"

REM == Konvertieren ==
call :log "[...] Konvertierung laeuft..."
call :log ""

node "%SCRIPT_DIR%build_pdf.mjs" %* >> "%LOG%" 2>&1
set "EXIT_CODE=%ERRORLEVEL%"

call :log ""
if %EXIT_CODE% EQU 0 (
    call :log "[OK] Konvertierung erfolgreich (exit code 0)"
) else (
    call :log "[FEHLER] Konvertierung fehlgeschlagen (exit code %EXIT_CODE%)"
    call :log ""
    call :log "  Haeufige Ursachen:"
    call :log "  - Playwright-Browser nicht installiert:"
    call :log "    cd %SCRIPT_DIR% && npx playwright install chromium"
    call :log "  - HTML-Datei hat Syntaxfehler"
    call :log "  - Pfad enthaelt Sonderzeichen"
    call :log ""
    call :log "  Detailliertes Log vom Script:"

    REM Zeige das Script-eigene .build.log falls vorhanden
    set "BUILD_LOG=%INPUT:.html=.build.log%"
    if exist "!BUILD_LOG!" (
        call :log "  Siehe: !BUILD_LOG!"
    )
)

:end
call :log "=== Fertig: %DATE% %TIME% ==="
echo.
echo Log: %LOG%
exit /b %EXIT_CODE%

:log
echo %~1
echo %~1 >> "%LOG%"
exit /b
