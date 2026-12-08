# Архитектура

```
Браузер (Nuxt 4 / Vue 3 / Tailwind 4, SSR)
   │  cookie-сессия (httpOnly, SameSite=Lax)
Nitro API (server/api/*)  ── requireUser / assertClass / assertStudent (серверный контроль доступа)
   │
   ├─ shared/analytics.ts          детерминированное ядро (чистые функции, Vitest)
   ├─ shared/importValidation.ts   валидация строк импорта
   ├─ shared/recommendations.ts    шаблонные рекомендации (без ИИ)
   ├─ shared/aiRecommendation.ts   проверка ответа LLM: основания из ядра
   ├─ server/utils/repo.ts         запросы, сборка аналитики, права, обезличивание
   ├─ server/utils/ai.ts           адаптеры Anthropic / OpenAI (fetch, ключи из env)
   ├─ server/utils/assistant.ts    помощник на правилах (режим без ключей)
   ├─ server/utils/xlsx.ts         экспорт ExcelJS
   └─ server/utils/db.ts, seed.ts  SQLite (node:sqlite), схема, синтетические данные
```

## Данные (SQLite)
`institutions`, `classes`, `students` (код + отображаемое имя), `users` (роль, scrypt-хеш, привязка к учреждению/обучающемуся), `teacher_classes`, `subjects`, `topics`, `results` (CHECK: 0 ≤ score ≤ max_score, max_score > 0), `recommendations` (draft/approved, source: template | ai:provider:model), `sessions` (SHA-256 токена, срок действия).

## API
| Метод | Путь | Роли |
|---|---|---|
| POST | /api/auth/login, /logout; GET /api/auth/me | все |
| GET | /api/meta | авторизованные (классы — только доступные) |
| GET | /api/classes/:id/dashboard | admin, teacher (назначенный класс) |
| GET | /api/students/:id, /results, /recommendations | admin, teacher (свой класс), student (только себя; только утверждённые рекомендации) |
| POST | /api/students/:id/recommendations | admin, teacher |
| PATCH/DELETE | /api/recommendations/:id | admin, teacher |
| POST | /api/import/preview, /api/import/commit; GET /api/import/template | admin, teacher (только обучающиеся доступных классов) |
| GET | /api/export/class, /api/export/student | по правам на класс/обучающегося |
| POST | /api/ai/chat, /api/ai/analyze | admin, teacher |
| GET | /api/overview | admin, manager (без имён) |
| GET/POST | /api/admin/data, /api/admin/:entity | admin |
| GET | /api/demo/pair | публично, только два синтетических демо-профиля без имён |

## Интеграция и масштабирование
Импорт построен на нормализованном формате строк (`student_code, subject, topic, date, score, max_score, work_type, error_category, attendance`) — адаптер электронного журнала должен лишь отдавать этот формат в `/api/import/commit`. Модель данных поддерживает несколько учреждений, классов, предметов. Размещение — один Node-процесс + файл SQLite на сервере учреждения; при росте — замена SQLite на PostgreSQL в `repo.ts`.

## Безопасность
scrypt-хеши паролей; случайные токены сессий, в БД хранится только SHA-256; httpOnly-cookie; ограничение попыток входа; права проверяются в каждом API-обработчике; повторная серверная валидация импорта; параметризованные SQL; ключи LLM только на сервере; обезличивание перед отправкой в LLM.

## Правила аналитики и импорта в 0.1.1

- Повторение при результате <60%, закрепление от 60% до <80%, уверенное освоение от 80%. При отсутствии наблюдений используется `nodata`, с `n=0`.
- Устойчивое снижение требует не менее трёх последовательных строго убывающих результатов и падения не менее 10 процентных пунктов. Проблемная тема класса требует повторения у не менее 30% обучающихся с данными по теме.
- Предметы и темы при импорте определяются в учреждении обучающегося из доступного класса. Сохранение выполняется под `BEGIN IMMEDIATE` со сверкой актуальных данных, включая ранее сохранённые строки. Новая колонка `work_id` допускает NULL.
- Публичный API демонстрации использует отдельный синтетический набор в памяти. Изменения рабочих результатов через импорт не меняют публичный пример.
- Состояние провайдера хранится в памяти процесса и обновляется по пользовательским обращениям. После перезапуска настроенный провайдер возвращается в состояние «не проверен».
