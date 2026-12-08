// Генерирует синтетические файлы для проверки импорта: samples/import/*.csv|xlsx
// Запуск: node scripts/generate-samples.mjs  (результат детерминирован)
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ExcelJS from 'exceljs'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'samples', 'import')
mkdirSync(OUT, { recursive: true })

let seed = 20261208
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
const pick = a => a[Math.floor(rnd() * a.length)]

const HEAD = ['student_code', 'subject', 'topic', 'date', 'score', 'max_score', 'work_type', 'error_category', 'attendance', 'work_id']
const A = Array.from({ length: 14 }, (_, i) => `7A-${String(i + 1).padStart(2, '0')}`)
const B = Array.from({ length: 4 }, (_, i) => `7B-${String(i + 1).padStart(2, '0')}`)
const MATH = { 'Обыкновенные дроби': 'Приведение к общему знаменателю', 'Десятичные дроби': 'Положение запятой', 'Проценты': 'Перевод процента в дробь', 'Уравнения': 'Перенос слагаемых', 'Пропорции': 'Основное свойство пропорции', 'Координатная плоскость': 'Порядок координат' }
const PHYS = { 'Механическое движение': 'Перевод единиц измерения', 'Плотность вещества': 'Выбор формулы', 'Сила и вес': 'Масса и вес', 'Давление': 'Перевод единиц измерения', 'Работа и мощность': 'Выбор формулы' }

/** Одна строка результата; ошибка указывается только при результате < 60%. */
function row(code, subject, topics, topic, date, workType, workId, max = 20, base = 0.72) {
  const p = Math.min(1, Math.max(0, base + (rnd() - 0.5) * 0.5))
  const score = Math.round(p * max)
  const att = rnd() < 0.05 ? 'late' : 'present'
  return [code, subject, topic, date, score, max, workType, score / max < 0.6 ? topics[topic] : '', att, workId]
}

const csv = (rows, { head = HEAD, sep = ',' } = {}) =>
  '﻿' + [head, ...rows].map(r => r.map(v => {
    const s = String(v ?? '')
    return s.includes(sep) || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s
  }).join(sep)).join('\r\n') + '\r\n'

async function xlsx(file, rows, { head = HEAD, sheet = 'results', dates = true } = {}) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(sheet)
  ws.addRow(head)
  const di = head.findIndex(h => ['date', 'дата', 'күні'].includes(h))
  rows.forEach(r => ws.addRow(r.map((v, i) => (dates && i === di && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : v))))
  ws.getRow(1).font = { bold: true }
  ws.columns.forEach(c => { c.width = 24 })
  if (di >= 0) ws.getColumn(di + 1).numFmt = 'dd.mm.yyyy'
  ws.views = [{ state: 'frozen', ySplit: 1 }]
  await wb.xlsx.writeFile(join(OUT, file))
}
const save = (file, text) => writeFileSync(join(OUT, file), text, 'utf8')

// 01 — корректный CSV: контрольная по математике, 7А
const r01 = []
for (const code of A) for (const topic of ['Обыкновенные дроби', 'Проценты', 'Пропорции'])
  r01.push(row(code, 'Математика', MATH, topic, '2026-12-02', 'Контрольная работа', `KR-M-2026-12-02-${code}-${topic.slice(0, 4)}`, 20, topic === 'Проценты' ? 0.6 : 0.75))
save('01_valid_math_7A.csv', csv(r01))

// 02 — корректный XLSX (даты как даты Excel): тест по физике, 7А
const r02 = []
for (const code of A) for (const topic of ['Давление', 'Работа и мощность'])
  r02.push(row(code, 'Физика', PHYS, topic, '2026-12-04', 'Тест', `T-P-2026-12-04-${code}-${topic.slice(0, 4)}`, 10, topic === 'Давление' ? 0.58 : 0.78))
await xlsx('02_valid_physics_7A.xlsx', r02)

// 03 — русские заголовки, разделитель «;», даты ДД.ММ.ГГГГ, дробные баллы с запятой, посещаемость словами
const RU = ['Код обучающегося', 'Предмет', 'Тема', 'Дата', 'Баллы', 'Максимум', 'Тип работы', 'Категория ошибки', 'Посещаемость']
const r03 = A.slice(0, 10).map((code, i) => {
  const score = (5 + rnd() * 5).toFixed(1).replace('.', ',')
  return [code, 'Математика', 'Уравнения', '03.12.2026', score, '10', 'Самостоятельная работа', Number(score.replace(',', '.')) < 6 ? 'Перенос слагаемых' : '', i === 4 ? 'опоздал' : 'да']
})
save('03_russian_headers_semicolon.csv', csv(r03, { head: RU, sep: ';' }))

// 04 — казахские заголовки, XLSX
const KK = ['Білім алушы коды', 'Пән', 'Тақырып', 'Күні', 'Алынған балл', 'Ең жоғары балл', 'Жұмыс түрі', 'Қате санаты', 'Қатысу']
const r04 = A.slice(0, 8).map(code => row(code, 'Математика', MATH, 'Десятичные дроби', '2026-12-05', 'Тест', '', 15, 0.7).slice(0, 8).concat('қатысты'))
await xlsx('04_kazakh_headers.xlsx', r04, { head: KK, sheet: 'нәтижелер' })

// 05 — смешанный файл: корректные строки и по одной строке на каждый тип ошибки
const r05 = [
  ['7A-01', 'Математика', 'Проценты', '2026-12-06', 12, 20, 'Тест', 'Перевод процента в дробь', 'present', 'ERR-OK-1'],
  ['7A-02', 'Математика', 'Обыкновенные дроби', '2026-12-06', 15, 20, 'Тест', '', 'present', 'ERR-OK-2'],
  ['7A-99', 'Математика', 'Проценты', '2026-12-06', 10, 20, 'Тест', '', 'present', ''],              // unknown_student
  ['7B-01', 'Математика', 'Проценты', '2026-12-06', 10, 20, 'Тест', '', 'present', ''],              // чужой класс для teacher (7А)
  ['7A-03', 'Химия', 'Проценты', '2026-12-06', 10, 20, 'Тест', '', 'present', ''],                   // unknown_subject
  ['7A-03', 'Математика', 'Логарифмы', '2026-12-06', 10, 20, 'Тест', '', 'present', ''],             // unknown_topic
  ['7A-04', 'Математика', 'Проценты', '31.02.2026', 10, 20, 'Тест', '', 'present', ''],              // bad_date
  ['7A-05', 'Математика', 'Проценты', '2027-01-15', 10, 20, 'Тест', '', 'present', ''],              // future_date
  ['7A-06', 'Математика', 'Проценты', '2026-12-06', 25, 20, 'Тест', '', 'present', ''],              // score_gt_max
  ['7A-07', 'Математика', 'Проценты', '2026-12-06', -3, 20, 'Тест', '', 'present', ''],              // negative
  ['7A-08', 'Математика', 'Проценты', '2026-12-06', 'десять', 20, 'Тест', '', 'present', ''],        // not_number
  ['7A-09', 'Математика', 'Проценты', '2026-12-06', 10, 0, 'Тест', '', 'present', ''],               // max_positive
  ['7A-10', 'Математика', 'Проценты', '2026-12-06', 10, 20, '', '', 'present', ''],                  // work_type required
  ['7A-11', 'Математика', 'Проценты', '2026-12-06', 10, 20, 'Тест', '', 'болел', ''],                // bad_attendance
  ['', 'Математика', 'Проценты', '2026-12-06', 10, 20, 'Тест', '', 'present', ''],                   // student_code required
  ['7A-12', 'Математика', 'Пропорции', '06.12.2026', 9, 20, 'Тест', 'Основное свойство пропорции', 'absent', 'ERR-OK-3']
]
save('05_errors_mixed.csv', csv(r05))

// 06 — дубликаты: 3 строки из файла 01, повтор внутри файла и одна новая строка
const r06 = [r01[0], r01[1], r01[2], ['7A-13', 'Математика', 'Уравнения', '2026-12-07', 16, 20, 'Тест', '', 'present', 'DUP-NEW-1'], ['7A-13', 'Математика', 'Уравнения', '2026-12-07', 16, 20, 'Тест', '', 'present', 'DUP-NEW-1']]
save('06_duplicates.csv', csv(r06))

// 07 — нет обязательной колонки max_score
const H07 = HEAD.filter(h => h !== 'max_score')
await xlsx('07_missing_column.xlsx', A.slice(0, 5).map(code => { const r = row(code, 'Математика', MATH, 'Проценты', '2026-12-07', 'Тест', ''); r.splice(5, 1); return r }), { head: H07 })

// 08 — класс 7Б (для teacher2@edulens.demo)
const r08 = []
for (const code of B) for (const topic of ['Проценты', 'Координатная плоскость'])
  r08.push(row(code, 'Математика', MATH, topic, '2026-12-03', 'Самостоятельная работа', `SR-7B-${code}-${topic.slice(0, 4)}`, 10))
save('08_class_7B_teacher2.csv', csv(r08))

// 09 — большой файл: семестр результатов 7А (≈500 строк)
const r09 = []
const allTopics = [...Object.keys(MATH).map(t => ['Математика', MATH, t]), ...Object.keys(PHYS).map(t => ['Физика', PHYS, t])]
for (let w = 0; w < 3; w++) for (const code of A) for (const [subj, map, topic] of allTopics) {
  const d = new Date(Date.UTC(2026, 8, 8 + w * 28 + Math.floor(rnd() * 20))).toISOString().slice(0, 10)
  r09.push(row(code, subj, map, topic, d, pick(['Самостоятельная работа', 'Тест', 'Контрольная работа']), `BULK-${w}-${code}-${subj[0]}-${topic.slice(0, 6)}`))
}
await xlsx('09_bulk_semester_7A.xlsx', r09)

console.log(`Готово: ${OUT}`)
