# AGENTS.md — правила для разработчиков и ИИ-агентов

- Стек: Nuxt 4 (app/), Nitro (server/), общий код в shared/, SQLite через встроенный `node:sqlite`.
- **Все показатели считает `shared/analytics.ts`.** LLM никогда не вычисляет метрики и не получает SQL-доступ.
- Пороги: <60 повторение, 60–79 закрепление, ≥80 уверенно (`DEFAULT_THRESHOLDS`). Отсутствие данных = `nodata`, не 0. Всегда показывать `n`.
- Устойчивое снижение: ≥3 последовательных строго убывающих результата и падение ≥10 п.п. (`sustainedDecline`).
- Доступ проверяется на сервере: `server/utils/repo.ts` (`canViewStudent`, `canViewClassDetail`) + `server/utils/auth.ts` (`requireUser`, `assert*`).
- В LLM — только обезличенные пакеты (`anonymized*Payload`). Ответ AI-методиста проходит `shared/aiRecommendation.ts`: основания берутся из ядра.
- Без негативных характеристик обучающихся. Рекомендации — черновики до утверждения преподавателем.
- Новые тексты интерфейса — в `app/composables/useI18n.ts` (ru + kk).
- Перед сдачей: `npm test`, `npm run typecheck`, `npm run build`. Секреты только в `.env` (в .gitignore).
- npm-скрипты вызывают `node node_modules/...` из-за `&` в пути проекта.
