@echo off
rem Serveur local minimal (les navigateurs bloquent la lecture des JSON en file://)
cd /d "%~dp0"
echo Ouvre http://localhost:8000
where py >nul 2>nul && (py -m http.server 8000 & goto :eof)
where python >nul 2>nul && (python -m http.server 8000 & goto :eof)
echo Python est introuvable : installe-le depuis python.org, ou utilise la version en ligne (GitHub Pages).
pause
