/** Валидация строк импорта (CSV/XLSX/ручной ввод). Некорректные строки в базу не попадают. */

export const IMPORT_COLUMNS = [
  'student_code', 'subject', 'topic', 'date', 'score', 'max_score', 'work_type', 'error_category', 'attendance', 'work_id'
] as const

export const REQUIRED_COLUMNS = ['student_code', 'subject', 'topic', 'date', 'score', 'max_score', 'work_type'] as const

/** Синонимы заголовков (рус./каз./англ.) → каноническое имя. */
const HEADER_ALIASES: Record<string, (typeof IMPORT_COLUMNS)[number]> = {
  student_code: 'student_code', student_id: 'student_code', 'код обучающегося': 'student_code', 'идентификатор обучающегося': 'student_code', 'білім алушы коды': 'student_code',
  subject: 'subject', 'предмет': 'subject', 'пән': 'subject',
  topic: 'topic', 'тема': 'topic', 'тақырып': 'topic',
  date: 'date', 'дата': 'date', 'күні': 'date',
  score: 'score', 'баллы': 'score', 'полученные баллы': 'score', 'балл': 'score', 'алынған балл': 'score',
  max_score: 'max_score', 'максимум': 'max_score', 'максимальные баллы': 'max_score', 'макс. балл': 'max_score', 'ең жоғары балл': 'max_score',
  work_type: 'work_type', 'тип работы': 'work_type', 'жұмыс түрі': 'work_type',
  error_category: 'error_category', 'категория ошибки': 'error_category', 'қате санаты': 'error_category',
  work_id: 'work_id',
  attendance: 'attendance', 'посещаемость': 'attendance', 'қатысу': 'attendance'
}

export function normalizeHeader(h: string): string | null {
  const k = String(h ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  return HEADER_ALIASES[k] ?? null
}

export interface RawRow { [k: string]: unknown }

export interface ValidRow {
  line: number
  studentId: number
  studentCode: string
  subjectId: number
  topicId: number
  subject: string
  topic: string
  date: string
  score: number
  maxScore: number
  workType: string
  workId: string | null
  errorCategory: string | null
  attendance: 'present' | 'absent' | 'late' | null
}

export interface RowError { line: number; field: string; code: string; value?: string }

export interface Lookups {
  /** код обучающегося → id (только доступные пользователю) */
  students: Map<string, number>
  /** название предмета (lowercase) → id */
  subjects: Map<string, number>
  subjectForStudent?: (studentId: number, name: string) => number | undefined
  /** `${subjectId}::${тема lowercase}` → id */
  topics: Map<string, number>
  today?: string
}

const ATTENDANCE: Record<string, ValidRow['attendance']> = {
  present: 'present', 'присутствовал': 'present', 'присутствовала': 'present', 'да': 'present', '1': 'present', 'қатысты': 'present', '+': 'present',
  absent: 'absent', 'отсутствовал': 'absent', 'отсутствовала': 'absent', 'нет': 'absent', '0': 'absent', 'қатыспады': 'absent', 'н': 'absent', '-': 'absent',
  late: 'late', 'опоздал': 'late', 'опоздала': 'late', 'кешікті': 'late'
}

export function calendarDate(date = new Date(), timeZone = 'Asia/Qyzylorda'): string {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
  const get = (type: string) => parts.find(part => part.type === type)?.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function parseDate(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10)
  const s = String(v ?? '').trim()
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  let y: number, mo: number, d: number
  if (m) { y = +m[1]!; mo = +m[2]!; d = +m[3]! }
  else if ((m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/))) { d = +m[1]!; mo = +m[2]!; y = +m[3]! }
  else return null
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null
  return dt.toISOString().slice(0, 10)
}

function num(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const s = String(v ?? '').trim().replace(',', '.')
  if (s === '' || !/^-?\d+(\.\d+)?$/.test(s)) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim())

/** Приводит заголовки сырых строк к каноническим. */
export function canonicalizeRows(rows: RawRow[]): { rows: RawRow[]; missingColumns: string[]; unknownColumns: string[] } {
  const headers = new Set<string>()
  const unknown = new Set<string>()
  const out = rows.map(r => {
    const o: RawRow = {}
    for (const [k, v] of Object.entries(r ?? {})) {
      const c = normalizeHeader(k)
      if (c) { o[c] = v; headers.add(c) } else if (k.trim()) unknown.add(k)
    }
    return o
  })
  const missingColumns = rows.length ? REQUIRED_COLUMNS.filter(c => !headers.has(c)) : []
  return { rows: out, missingColumns, unknownColumns: [...unknown] }
}

export function validateRows(rows: RawRow[], lk: Lookups, firstLine = 2): { valid: ValidRow[]; errors: RowError[] } {
  const valid: ValidRow[] = []
  const errors: RowError[] = []
  const today = lk.today ?? calendarDate()
  rows.forEach((r, i) => {
    const line = firstLine + i
    const e: RowError[] = []
    const code = str(r.student_code).toUpperCase()
    const subject = str(r.subject)
    const topic = str(r.topic)
    const workType = str(r.work_type)
    if (!code && !subject && !topic && !str(r.date) && !str(r.score)) return // пустая строка
    const studentId = lk.students.get(code)
    if (!code) e.push({ line, field: 'student_code', code: 'required' })
    else if (studentId === undefined) e.push({ line, field: 'student_code', code: 'unknown_student', value: code })
    const subjectId = lk.subjectForStudent
      ? (studentId === undefined ? undefined : lk.subjectForStudent(studentId, subject.toLowerCase()))
      : lk.subjects.get(subject.toLowerCase())
    if (!subject) e.push({ line, field: 'subject', code: 'required' })
    else if (subjectId === undefined) e.push({ line, field: 'subject', code: 'unknown_subject', value: subject })
    let topicId: number | undefined
    if (!topic) e.push({ line, field: 'topic', code: 'required' })
    else if (subjectId !== undefined) {
      topicId = lk.topics.get(`${subjectId}::${topic.toLowerCase()}`)
      if (topicId === undefined) e.push({ line, field: 'topic', code: 'unknown_topic', value: topic })
    }
    const date = parseDate(r.date)
    if (!str(r.date) && !(r.date instanceof Date)) e.push({ line, field: 'date', code: 'required' })
    else if (!date) e.push({ line, field: 'date', code: 'bad_date', value: str(r.date) })
    else if (date > today) e.push({ line, field: 'date', code: 'future_date', value: date })
    const score = num(r.score)
    const maxScore = num(r.max_score)
    if (str(r.score) === '') e.push({ line, field: 'score', code: 'required' })
    else if (score === null) e.push({ line, field: 'score', code: 'not_number', value: str(r.score) })
    else if (score < 0) e.push({ line, field: 'score', code: 'negative', value: str(r.score) })
    if (str(r.max_score) === '') e.push({ line, field: 'max_score', code: 'required' })
    else if (maxScore === null) e.push({ line, field: 'max_score', code: 'not_number', value: str(r.max_score) })
    else if (maxScore <= 0) e.push({ line, field: 'max_score', code: 'max_positive', value: str(r.max_score) })
    if (score !== null && maxScore !== null && maxScore > 0 && score > maxScore) e.push({ line, field: 'score', code: 'score_gt_max', value: `${score} > ${maxScore}` })
    if (!workType) e.push({ line, field: 'work_type', code: 'required' })
    else if (workType.length > 60) e.push({ line, field: 'work_type', code: 'too_long' })
    const attRaw = str(r.attendance).toLowerCase()
    let attendance: ValidRow['attendance'] = null
    if (attRaw) {
      attendance = ATTENDANCE[attRaw] ?? null
      if (!attendance) e.push({ line, field: 'attendance', code: 'bad_attendance', value: attRaw })
    }
    const errorCategory = str(r.error_category) || null
    if (errorCategory && errorCategory.length > 80) e.push({ line, field: 'error_category', code: 'too_long' })
    const workId = str(r.work_id) || null
    if (workId && workId.length > 120) e.push({ line, field: 'work_id', code: 'too_long' })
    if (e.length) { errors.push(...e); return }
    valid.push({
      line, studentId: studentId!, studentCode: code, subjectId: subjectId!, topicId: topicId!, subject, topic,
      date: date!, score: score!, maxScore: maxScore!, workType, workId, errorCategory, attendance
    })
  })
  return { valid, errors }
}
