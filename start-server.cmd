@echo off
cd /d "%~dp0"
echo Starting air-ground inspection backend...
if not exist node_modules (
  echo Installing npm dependencies...
  npm install
)
start "" "http://localhost:3001/"
start "" "http://localhost:3001/admin/"
npm start
