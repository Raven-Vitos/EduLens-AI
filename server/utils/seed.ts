/**
 * Воспроизводимый синтетический набор данных (фиксированный seed PRNG).
 * Все имена вымышленные. Реальные персональные данные не используются.
 */
import type { DatabaseSync } from 'node:sqlite'
import { hashPassword } from './password'

export const DEMO_ACCOUNTS = [
  { email: 'admin@edulens.demo', password: 'Admin2026!', role: 'admin', name: 'Администратор (демо)' },
  { email: 'teacher@edulens.demo', password: 'Teacher2026!', role: 'teacher', name: 'Айгерим Сапарова (демо)' },
  { email: 'student@edulens.demo', password: 'Student2026!', role: 'student', name: 'Ученик 7А-01 (демо)' },
  { email: 'manager@edulens.demo', password: 'Manager2026!', role: 'manager', name: 'Завуч (демо)' }
] as const

export const DEMO_PAIR = { a: '7A-01', b: '7A-02' }

export const MATH_TOPICS = ['Обыкновенные дроби', 'Десятичные дроби', 'Проценты', 'Уравнения', 'Пропорции', 'Координатная плоскость']
export const PHYS_TOPICS = ['Механическое движение', 'Плотность вещества', 'Сила и вес', 'Давление', 'Работа и мощность']

const NAMES = ['Алия', 'Тимур', 'Дана', 'Арман', 'Мария', 'Ержан', 'София', 'Данияр', 'Амина', 'Илья', 'Камила', 'Нурлан', 'Ева', 'Санжар',
  'Аружан', 'Максим', 'Томирис', 'Руслан', 'Мадина', 'Артём', 'Жанель', 'Алихан', 'Полина', 'Бекзат', 'Анель', 'Глеб']

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Даты работ: понедельники/среды с 2026-09-14, по одной на «слот». */
function slotDate(slot: number): string {
  const d = new Date(Date.UTC(2026, 8, 14))
  d.setUTCDate(d.getUTCDate() + Math.floor(slot / 2) * 7 + (slot % 2) * 2)
  return d.toISOString().slice(0, 10)
}

const MATH_ERRORS: Record<string, string> = {
  'Обыкновенные дроби': 'Приведение к общему знаменателю', 'Десятичные дроби': 'Положение запятой', 'Проценты': 'Перевод процента в дробь',
  'Уравнения': 'Перенос слагаемых', 'Пропорции': 'Основное свойство пропорции', 'Координатная плоскость': 'Порядок координат'
}
const PHYS_ERRORS: Record<string, string> = {
  'Механическое движение': 'Перевод единиц измерения', 'Плотность вещества': 'Выбор формулы', 'Сила и вес': 'Масса и вес',
  'Давление': 'Перевод единиц измерения', 'Работа и мощность': 'Выбор формулы'
}
/** Темы, по которым класс в демо-данных показывает улучшение (пример положительной динамики). */
const IMPROVING = new Set(['Уравнения', 'Сила и вес'])
const WORK_TYPES = ['Самостоятельная работа', 'Тест', 'Контрольная работа']

export function seedDemo(db: DatabaseSync) {
  const rnd = mulberry32(20260917)
  db.exec('BEGIN')
  try {
    db.prepare('INSERT INTO institutions (id, name) VALUES (1, ?)').run('Школа-лицей «Демо» (синтетические данные)')
    db.prepare('INSERT INTO classes (id, institution_id, name, grade) VALUES (1, 1, ?, 7), (2, 1, ?, 7)').run('7А', '7Б')
    const subj = db.prepare('INSERT INTO subjects (id, institution_id, name) VALUES (?, 1, ?)')
    subj.run(1, 'Математика'); subj.run(2, 'Физика')
    const top = db.prepare('INSERT INTO topics (subject_id, name, position) VALUES (?, ?, ?)')
    const topicIds: Record<string, number> = {}
    MATH_TOPICS.forEach((t, i) => { topicIds[t] = Number(top.run(1, t, i).lastInsertRowid) })
    PHYS_TOPICS.forEach((t, i) => { topicIds[t] = Number(top.run(2, t, i).lastInsertRowid) })

    const st = db.prepare('INSERT INTO students (class_id, code, display_name) VALUES (?, ?, ?)')
    const students: { id: number; code: string; cls: number; idx: number }[] = []
    NAMES.forEach((n, i) => {
      const cls = i < 14 ? 1 : 2
      const idx = cls === 1 ? i + 1 : i - 13
      const code = `${cls === 1 ? '7A' : '7B'}-${String(idx).padStart(2, '0')}`
      const initial = 'АБВГДЕЖЗИКЛМНОПРСТ'[i % 18]
      students.push({ id: Number(st.run(cls, code, `${n} ${initial}.`).lastInsertRowid), code, cls, idx })
    })

    const users = db.prepare('INSERT INTO users (email, password_hash, name, role, institution_id, student_id) VALUES (?, ?, ?, ?, 1, ?)')
    const ids: Record<string, number> = {}
    for (const a of DEMO_ACCOUNTS) {
      const sid = a.role === 'student' ? students.find(s => s.code === DEMO_PAIR.a)!.id : null
      ids[a.role] = Number(users.run(a.email, hashPassword(a.password), a.name, a.role, sid).lastInsertRowid)
    }
    // Второй преподаватель (класс 7Б) — для демонстрации разграничения доступа
    const t2 = Number(users.run('teacher2@edulens.demo', hashPassword('Teacher2026!'), 'Ольга Ким (демо)', 'teacher', null).lastInsertRowid)
    db.prepare('INSERT INTO teacher_classes (teacher_id, class_id) VALUES (?, 1), (?, 2)').run(ids.teacher!, t2)

    const ins = db.prepare('INSERT INTO results (student_id, topic_id, date, score, max_score, work_type, error_category, attendance, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    const add = (sid: number, topic: string, slot: number, pct: number, errMap: Record<string, string>, forceErr = false, max = 20) => {
      const p = Math.max(0, Math.min(100, pct))
      const score = Math.round((p / 100) * max * 2) / 2
      const err = forceErr || (p < 65 && rnd() < 0.75) ? errMap[topic]! : null
      const att = p < 50 && rnd() < 0.3 ? 'late' : 'present'
      ins.run(sid, topicIds[topic]!, slotDate(slot), score, max, WORK_TYPES[slot % 3]!, err, att, ids.teacher!)
    }

    // Особый сценарий: одинаковый средний 75%, разные пробелы
    const pair: Record<string, Record<string, number[]>> = {
      [DEMO_PAIR.a]: { 'Обыкновенные дроби': [85, 90, 95], 'Десятичные дроби': [80, 85, 90], 'Проценты': [40, 35, 30], 'Уравнения': [85, 90, 95] },
      [DEMO_PAIR.b]: { 'Обыкновенные дроби': [50, 45, 40], 'Десятичные дроби': [75, 80, 85], 'Проценты': [90, 95, 100], 'Уравнения': [75, 80, 85] }
    }
    const pairSlots = { 'Обыкновенные дроби': [0, 4, 8], 'Десятичные дроби': [1, 5, 9], 'Проценты': [2, 6, 10], 'Уравнения': [3, 7, 11] } as Record<string, number[]>

    for (const s of students) {
      const pairData = pair[s.code]
      if (pairData) {
        for (const [topic, vals] of Object.entries(pairData)) {
          vals.forEach((v, k) => add(s.id, topic, pairSlots[topic]![k]!, v, MATH_ERRORS, v < 60))
        }
        // «Пропорции» и «Координатная плоскость» — намеренно без данных (не равно нулю)
        PHYS_TOPICS.forEach((topic, ti) => [0, 1, 2].forEach(k => add(s.id, topic, ti + k * 5 + 1, 74 + rnd() * 16, PHYS_ERRORS)))
        continue
      }
      const ability = 52 + rnd() * 40
      // Сценарии динамики: 7A-05 — устойчивое снижение; 7A-07 и 7B-03 — улучшение
      const trend = s.code === '7A-05' || s.code === '7B-06' ? -9 : s.code === '7A-07' || s.code === '7B-03' ? 8 : (rnd() - 0.5) * 3
      const all: { subject: 'm' | 'p'; topic: string; offset: number }[] = [
        ...MATH_TOPICS.map(t => ({ subject: 'm' as const, topic: t, offset: t === 'Проценты' ? -14 : t === 'Пропорции' ? -8 : (rnd() - 0.5) * 18 })),
        ...PHYS_TOPICS.map(t => ({ subject: 'p' as const, topic: t, offset: t === 'Давление' ? -12 : (rnd() - 0.5) * 18 }))
      ]
      for (const { subject, topic, offset } of all) {
        const ti = subject === 'm' ? MATH_TOPICS.indexOf(topic) : PHYS_TOPICS.indexOf(topic)
        for (let k = 0; k < 3; k++) {
          const decliner = s.code === '7A-05' || s.code === '7B-06'
          if (!decliner && rnd() < 0.06) continue // пропуски данных
          if (s.code === '7B-04' && topic === 'Координатная плоскость') continue // тема без данных
          const slot = subject === 'm' ? ti + k * 6 : ti + k * 5 + 1
          const steps = slot / 3
          const val = decliner
            ? 86 - slot * 3.2 // монотонное снижение (шаг больше шага округления)
            : ability + offset + trend * steps + (IMPROVING.has(topic) ? (k - 1) * 9 : 0) + (rnd() - 0.5) * 10
          add(s.id, topic, slot, val, subject === 'm' ? MATH_ERRORS : PHYS_ERRORS)
        }
      }
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
