@echo off
title NeuralPad Launcher
echo ===================================================
echo           Starting NeuralPad Services
echo ===================================================

:: 0. Local Redis Server (:6379) - Zero-Docker fallback
start "NeuralPad - 0. Redis Server (:6379)" cmd /k "cd /d %~dp0backend\shared\redis && node local-server.js"

:: 1. API Gateway (Port 8000)
start "NeuralPad - 1. Gateway (:8000)" cmd /k "cd /d %~dp0backend\gateway && npm run dev"

:: 2. Auth Service (Port 8001)
start "NeuralPad - 2. Auth Service (:8001)" cmd /k "cd /d %~dp0backend\services\auth && npm run dev"

:: 3. Project Service (Port 8002)
start "NeuralPad - 3. Project Service (:8002)" cmd /k "cd /d %~dp0backend\services\project && npm run dev"

:: 4. File Service (Port 8003)
start "NeuralPad - 4. File Service (:8003)" cmd /k "cd /d %~dp0backend\services\file && npm run dev"

:: 5. AI Service (Port 8004)
start "NeuralPad - 5. AI Service (:8004)" cmd /k "cd /d %~dp0backend\services\ai && npm run dev"

:: 6. Terminal Service (Port 8005)
start "NeuralPad - 6. Terminal Service (:8005)" cmd /k "cd /d %~dp0backend\services\terminal && npm run dev"

:: 7. Frontend (Port 5173)
start "NeuralPad - 7. Frontend (:5173)" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo [OK] All services launched in separate windows!
echo Redis is active on 127.0.0.1:6379.
echo Frontend URL: http://localhost:5173
echo Gateway URL:  http://localhost:8000
echo.
pause
