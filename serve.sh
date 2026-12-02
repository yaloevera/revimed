#!/bin/sh
# Serveur local minimal (les navigateurs bloquent la lecture des JSON en file://)
cd "$(dirname "$0")" && echo "Ouvre http://localhost:8000" && (python3 -m http.server 8000 2>/dev/null || python -m SimpleHTTPServer 8000)
