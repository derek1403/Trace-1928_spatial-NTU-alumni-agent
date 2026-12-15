@echo off
rem Double-click to play the 3D campus prototype on this computer.
rem It starts a small web server (tools\serve.py) and opens the game in your browser.
rem Keep this window open while you play; close it to stop.
rem   start.bat --lan     also let phones on the same Wi-Fi connect
rem   start.bat --query debug     open with the debug overlay (fps, position)
rem   start.bat --practice D:\path\to\practice   take the detailed buildings from another folder
setlocal
cd /d "%~dp0"
title Trace 1928 - local server

set "PY="
set "PYARG="
py -3 -c "import sys" >nul 2>nul && (set "PY=py" & set "PYARG=-3")
if not defined PY python -c "import sys" >nul 2>nul && set "PY=python"
if not defined PY python3 -c "import sys" >nul 2>nul && set "PY=python3"
if not defined PY for /d %%D in ("%LOCALAPPDATA%\Programs\Python\Python3*") do if exist "%%~D\python.exe" set "PY=%%~D\python.exe"
if not defined PY for /d %%B in ("%ProgramFiles%\Blender Foundation\Blender*") do for /d %%V in ("%%~B\*") do if exist "%%~V\python\bin\python.exe" set "PY=%%~V\python\bin\python.exe"

if not defined PY (
  echo.
  echo   Python 3 was not found on this computer.
  echo   Install it from https://www.python.org/downloads/ and tick "Add python.exe to PATH",
  echo   then double-click start.bat again.
  echo.
  pause
  exit /b 1
)

"%PY%" %PYARG% tools\serve.py %*
if errorlevel 1 pause
