@echo off
chcp 65001 >nul
cd /d "%~dp0"
py -3 -X utf8 "01_開發區\tools\release.py" prepare
if errorlevel 1 echo 操作未完成，請檢查上方訊息。
pause
