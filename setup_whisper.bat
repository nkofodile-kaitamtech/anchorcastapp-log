@echo off
setlocal enabledelayedexpansion
echo.
echo  ================================================
echo   SermonCast ^— Whisper Local Transcription Setup
echo  ================================================
echo.
echo  This downloads a portable Python 3.12 + Whisper
echo  into your SermonCast folder. No system changes.
echo  Requires internet for first-time setup (~200 MB).
echo.

set "SERMONCAST_DIR=%~dp0"
set "PYTHON_DIR=%SERMONCAST_DIR%python"
set "PYTHON_EXE=%PYTHON_DIR%\python.exe"
set "PYTHON_ZIP=%SERMONCAST_DIR%python312.zip"
set "GETPIP=%SERMONCAST_DIR%get-pip.py"
set "PYTHON_URL=https://www.python.org/ftp/python/3.12.8/python-3.12.8-embed-amd64.zip"
set "GETPIP_URL=https://bootstrap.pypa.io/get-pip.py"

:: ── Step 1: Check if already set up ──────────────────────────────────────────
if exist "%PYTHON_EXE%" (
    echo  Portable Python already present.
    "%PYTHON_EXE%" -c "from faster_whisper import WhisperModel; print('faster-whisper already installed')" 2>nul
    if !errorlevel! equ 0 (
        echo  faster-whisper already installed.
        goto :download_model
    )
    echo  Re-installing faster-whisper...
    goto :install_pip
)

:: ── Step 2: Check for PowerShell (for downloading) ───────────────────────────
where powershell >nul 2>&1
if %errorlevel% neq 0 (
    echo  ERROR: PowerShell not found. Cannot download files.
    if not defined ANCHORCAST_NONINTERACTIVE pause
    exit /b 1
)

:: ── Step 3: Download portable Python 3.12 ────────────────────────────────────
echo  [1/4] Downloading portable Python 3.12 (~11 MB)...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "Invoke-WebRequest -Uri '%PYTHON_URL%' -OutFile '%PYTHON_ZIP%' -UseBasicParsing"
if %errorlevel% neq 0 (
    echo  ERROR: Failed to download Python.
    echo  Check your internet connection and try again.
    if not defined ANCHORCAST_NONINTERACTIVE pause
    exit /b 1
)

:: ── Step 4: Extract Python ────────────────────────────────────────────────────
echo  [2/4] Extracting Python to python\ folder...
if not exist "%PYTHON_DIR%" mkdir "%PYTHON_DIR%"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "Expand-Archive -Path '%PYTHON_ZIP%' -DestinationPath '%PYTHON_DIR%' -Force"
if %errorlevel% neq 0 (
    echo  ERROR: Failed to extract Python.
    if not defined ANCHORCAST_NONINTERACTIVE pause
    exit /b 1
)
del "%PYTHON_ZIP%" 2>nul

:: ── Step 5: Enable site-packages (required for pip to work) ──────────────────
echo  Configuring Python...
:: The embedded zip has a python312._pth file that needs site-packages enabled
for %%F in ("%PYTHON_DIR%\python3*._pth") do (
    :: Replace #import site with import site
    powershell -NoProfile -ExecutionPolicy Bypass -Command ^
        "(Get-Content '%%F') -replace '#import site', 'import site' | Set-Content '%%F'"
)

:install_pip
:: ── Step 6: Download and install pip ─────────────────────────────────────────
echo  [3/4] Installing pip...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "Invoke-WebRequest -Uri '%GETPIP_URL%' -OutFile '%GETPIP%' -UseBasicParsing"
if %errorlevel% neq 0 (
    echo  ERROR: Failed to download get-pip.py
    if not defined ANCHORCAST_NONINTERACTIVE pause
    exit /b 1
)
"%PYTHON_EXE%" "%GETPIP%" --quiet
del "%GETPIP%" 2>nul

:: ── Step 7: Install faster-whisper ───────────────────────────────────────────
echo  [4/4] Installing faster-whisper (this may take a minute)...
"%PYTHON_EXE%" -m pip install faster-whisper --quiet --no-warn-script-location
if %errorlevel% neq 0 (
    echo  ERROR: faster-whisper install failed.
    echo  Check your internet connection and try again.
    if not defined ANCHORCAST_NONINTERACTIVE pause
    exit /b 1
)

:: Verify
"%PYTHON_EXE%" -c "from faster_whisper import WhisperModel; print('faster-whisper OK')"
if %errorlevel% neq 0 (
    echo  ERROR: faster-whisper not working after install.
    if not defined ANCHORCAST_NONINTERACTIVE pause
    exit /b 1
)

:download_model
:: ── Step 8: Download the Whisper model ───────────────────────────────────────
echo.
echo  Downloading Whisper base model (~74 MB)...
echo  This is stored in your user folder and reused across runs.
echo.
"%PYTHON_EXE%" -c "from faster_whisper import WhisperModel; print('Downloading model...'); m=WhisperModel('base', device='cpu', compute_type='int8'); print('Model ready!')"
if %errorlevel% neq 0 (
    echo  ERROR: Model download failed. Check internet and try again.
    if not defined ANCHORCAST_NONINTERACTIVE pause
    exit /b 1
)

echo.
echo  ================================================
echo   Setup complete!
echo  ================================================
echo.
echo  - Portable Python 3.12: %PYTHON_DIR%
echo  - Whisper model: base (~74 MB, downloaded once)
echo.
echo  Restart SermonCast. The [LIVE] badge will appear
echo  in the transcript panel when Whisper is active.
echo.
if not defined ANCHORCAST_NONINTERACTIVE pause
