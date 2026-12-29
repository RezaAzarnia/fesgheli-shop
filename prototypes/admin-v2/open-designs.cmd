@echo off
rem Double-click: starts the three designs of the panel and opens them in the browser. Close this window to stop.
cd /d "%~dp0"
start "" http://127.0.0.1:3120/
node serve.mjs
pause
