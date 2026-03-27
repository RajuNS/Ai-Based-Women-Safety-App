@echo off
echo 🛡️ VIRTUAL GUARDIAN - MOBILE CONNECTION POWER-FIX 🛡️
echo ----------------------------------------------------
echo.

echo 1. Stopping old processes...
taskkill /F /IM python.exe /T >nul 2>&1
taskkill /F /FI "WINDOWTITLE eq uvicorn*" /T >nul 2>&1

echo 2. Opening Firewall for Mobile App (8070, 8081)...
powershell -Command "Start-Process powershell -ArgumentList 'New-NetFirewallRule -DisplayName \"Allow Virtual Guardian\" -Direction Inbound -LocalPort 8070,8081 -Protocol TCP -Action Allow -ErrorAction SilentlyContinue' -Verb RunAs"

echo 3. Verifying IP Address (Should be 10.115.210.70)...
ipconfig | findstr "IPv4"

echo 4. Starting Backend on 10.115.210.70:8070...
cd /d "%~dp0"
python -m uvicorn main:app --host 0.0.0.0 --port 8070 --reload

pause
