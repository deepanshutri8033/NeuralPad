# NeuralPad - Launch All Services Script (PowerShell)
Write-Host "===================================================" -ForegroundColor Cyan
Write-Host "           Starting NeuralPad Services             " -ForegroundColor Cyan
Write-Host "===================================================" -ForegroundColor Cyan

$root = $PSScriptRoot

# 0. Local Redis Server (:6379)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend\shared\redis'; Write-Host '--- Redis Server (:6379) ---' -ForegroundColor Magenta; node local-server.js"

# 1. API Gateway (Port 8000)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend\gateway'; Write-Host '--- Gateway (:8000) ---' -ForegroundColor Green; npm run dev"

# 2. Auth Service (Port 8001)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend\services\auth'; Write-Host '--- Auth Service (:8001) ---' -ForegroundColor Green; npm run dev"

# 3. Project Service (Port 8002)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend\services\project'; Write-Host '--- Project Service (:8002) ---' -ForegroundColor Green; npm run dev"

# 4. File Service (Port 8003)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend\services\file'; Write-Host '--- File Service (:8003) ---' -ForegroundColor Green; npm run dev"

# 5. AI Service (Port 8004)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend\services\ai'; Write-Host '--- AI Service (:8004) ---' -ForegroundColor Green; npm run dev"

# 6. Terminal Service (Port 8005)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend\services\terminal'; Write-Host '--- Terminal Service (:8005) ---' -ForegroundColor Green; npm run dev"

# 7. Frontend (Port 5173)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; Write-Host '--- Frontend (:5173) ---' -ForegroundColor Green; npm run dev"

Write-Host "`nAll services launched in separate windows!" -ForegroundColor Green
Write-Host "Redis:    http://127.0.0.1:6379" -ForegroundColor Magenta
Write-Host "Frontend: http://localhost:5173" -ForegroundColor Yellow
Write-Host "Gateway:  http://localhost:8000" -ForegroundColor Yellow
