@echo off
rem EduLens AI - быстрый запуск платформы (Windows)
rem   start.cmd           - установить зависимости и собрать при необходимости, затем запустить
rem   start.cmd rebuild   - принудительно пересобрать перед запуском
rem   start.cmd reset     - сбросить демо-базу SQLite перед запуском
rem Переменные: PORT (по умолчанию 3000), NO_BROWSER=1 - не открывать браузер.
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title EduLens AI

where node >nul 2>&1
if errorlevel 1 (
  echo [EduLens] Node.js не найден. Установите Node.js 22.13 или новее: https://nodejs.org
  pause
  exit /b 1
)

if not defined PORT set "PORT=3000"

if not exist "node_modules\nuxt\bin\nuxt.mjs" (
  echo [EduLens] Установка зависимостей...
  call npm install
  if errorlevel 1 goto :fail
)

if /i "%~1"=="rebuild" if exist ".output" rmdir /s /q ".output"

if not exist ".output\server\index.mjs" (
  echo [EduLens] Сборка production-версии...
  node node_modules/nuxt/bin/nuxt.mjs build
  if errorlevel 1 goto :fail
)

if /i "%~1"=="reset" (
  echo [EduLens] Сброс демо-базы...
  node scripts/reset-db.mjs
  if errorlevel 1 goto :fail
)

if not exist ".env" echo [EduLens] Файл .env не найден: AI-блоки работают без ключей, на правилах.

echo.
echo [EduLens] Запуск: http://localhost:%PORT%/demo
echo [EduLens] Вход преподавателя: teacher@edulens.demo / Teacher2026!
echo [EduLens] Остановка: Ctrl+C
echo.

if not "%NO_BROWSER%"=="1" start "" cmd /c "timeout /t 4 /nobreak >nul & start "" http://localhost:%PORT%/demo"

node --env-file-if-exists=.env .output/server/index.mjs
goto :eof

:fail
echo [EduLens] Ошибка. Подробности выше.
pause
exit /b 1
