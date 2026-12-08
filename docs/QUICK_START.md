# Быстрый старт — EduLens AI 0.1.1

1. Установите Node.js ≥ 22.13. На Windows можно просто дважды щёлкнуть `start.cmd` и пропустить шаги 2–3.
2. `npm install` (если npm запросит разрешение на install-script esbuild: `npm install-scripts approve esbuild`).
3. `npm run build && npm start` → http://localhost:3000. Режим разработки: `npm run dev`.
4. Откройте `/demo` — сценарий «75% ≠ 75%» без входа.
5. Войдите: `teacher@edulens.demo` / `Teacher2026!` (остальные учётные записи — в README).
6. AI (необязательно): `cp .env.example .env`, укажите `AI_PROVIDER` и ключ. Без ключа AI-блоки работают на правилах.
7. Сброс данных: `npm run db:reset`. Проверки: `npm test`, `npm run typecheck`, `npm run build`.

> Путь проекта может содержать `&`: npm-скрипты вызывают `node node_modules/...` напрямую.
