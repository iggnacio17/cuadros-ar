@echo off
cd /d "%~dp0"
title Cuadros AR - Editor
start "" cmd /c "timeout /t 2 >nul & start http://localhost:8090/editor.html"
python servidor.py 8090
pause
