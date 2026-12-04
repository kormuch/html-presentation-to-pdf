@echo off
setlocal EnableDelayedExpansion

REM ============================================================================
REM  Konvertiert ALLE HTML-Dateien im input/ Ordner zu PDF im output/ Ordner.
REM  Usage: build_all.bat
REM  Einfach HTML-Dateien in input/ ablegen und dieses Script ausfuehren.
REM ============================================================================

set "SCRIPT_DIR=%~dp0"
set "INPUT_DIR=%SCRIPT_DIR%input"
set "OUTPUT_DIR=%SCRIPT_DIR%output"
set "LOG=%SCRIPT_DIR%build_all.log"
echo. > "%LOG%"
call :log "=== build_all.bat gestartet: %DATE% %TIME% ==="

REM == Ordner pruefen ==
if not exist "%INPUT_DIR%" (
    mkdir "%INPUT_DIR%"
    call :log "[INFO] input/ Ordner erstellt. HTML-Dateien dort ablegen und erneut starten."
    goto :end
)
if not exist "%OUTPUT_DIR%" mkdir "%OUTPUT_DIR%"

REM == Node.js pruefen ==
where node >nul 2>&1
if errorlevel 1 (
    call :log "[FEHLER] Node.js nicht gefunden. Bitte installieren: https://nodejs.org"
    goto :end
)

REM == Dependencies pruefen ==
if not exist "%SCRIPT_DIR%node_modules\playwright" (
    call :log "[FEHLER] Dependencies fehlen. Loesung: cd %SCRIPT_DIR% && npm install"
    goto :end
)

REM == HTML-Dateien zaehlen ==
set "COUNT=0"
set "SUCCESS=0"
set "FAIL=0"

for %%f in ("%INPUT_DIR%\*.html" "%INPUT_DIR%\*.htm") do (
    set /a COUNT+=1
)

if %COUNT% EQU 0 (
    call :log "[INFO] Keine HTML-Dateien in input/ gefunden."
    call :log "       HTML-Praesentationen in den Ordner input/ ablegen und erneut starten."
    goto :end
)

call :log "[OK] %COUNT% HTML-Datei(en) gefunden in input/"
call :log ""

REM == Jede Datei konvertieren ==
for %%f in ("%INPUT_DIR%\*.html" "%INPUT_DIR%\*.htm") do (
    set "BASENAME=%%~nf"
    set "INPUT_FILE=%%f"
    set "OUTPUT_FILE=%OUTPUT_DIR%\!BASENAME!.pdf"

    call :log "--- !BASENAME! ---"
    call :log "[...] Konvertiere: %%~nxf"

    node "%SCRIPT_DIR%build_pdf.mjs" "!INPUT_FILE!" "!OUTPUT_FILE!" >> "%LOG%" 2>&1
    set "EXIT_CODE=!ERRORLEVEL!"

    if !EXIT_CODE! EQU 0 (
        if exist "!OUTPUT_FILE!" (
            for %%s in ("!OUTPUT_FILE!") do set "FSIZE=%%~zs"
            set /a "FSIZE_KB=!FSIZE! / 1024"
            call :log "[OK] !BASENAME!.pdf (!FSIZE_KB! KB)"
            set /a SUCCESS+=1
        ) else (
            call :log "[FEHLER] PDF nicht erstellt: !OUTPUT_FILE!"
            set /a FAIL+=1
        )
    ) else (
        call :log "[FEHLER] Konvertierung fehlgeschlagen (exit code !EXIT_CODE!)"
        set /a FAIL+=1
    )
    call :log ""
)

REM == Zusammenfassung ==
call :log "=== Ergebnis ==="
call :log "  Gesamt:      %COUNT%"
call :log "  Erfolgreich: %SUCCESS%"
call :log "  Fehlerhaft:  %FAIL%"
call :log "  Output:      %OUTPUT_DIR%"

:end
call :log ""
call :log "=== Fertig: %DATE% %TIME% ==="
echo.
echo Log: %LOG%
exit /b

:log
echo %~1
echo %~1 >> "%LOG%"
exit /b
