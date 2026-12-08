import { parseDate } from '../../shared/importValidation'
import { createHash, randomBytes } from 'node:crypto'
import { createError, getCookie, setCookie, deleteCookie, type H3Event } from 'h3'
import { useDb } from './db'
import { canEditStudent, canViewClassDetail, canViewStudent, type Role, type SessionUser } from './repo'

const COOKIE = 'edulens_session'
const sha = (s: string) => createHash('sha256').update(s).digest('hex')

export function createSession(event: H3Event, userId: number) {
  const token = randomBytes(32).toString('base64url')
  const ttl = Number(process.env.SESSION_TTL_HOURS || 12) * 3600
  useDb().prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha(token), userId, Date.now() + ttl * 1000)
  setCookie(event, COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: ttl, secure: process.env.COOKIE_SECURE === 'true' })
}

export function destroySession(event: H3Event) {
  const token = getCookie(event, COOKIE)
  if (token) useDb().prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token))
  deleteCookie(event, COOKIE, { path: '/' })
}

export function getSessionUser(event: H3Event): SessionUser | null {
  const token = getCookie(event, COOKIE)
  if (!token) return null
  const r = useDb().prepare(`SELECT u.id, u.email, u.name, u.role, u.institution_id AS institutionId, u.student_id AS studentId, s.expires_at AS exp
    FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`).get(sha(token)) as any
  if (!r || r.exp < Date.now()) return null
  const { exp, ...user } = r
  return user as SessionUser
}

export function requireUser(event: H3Event, roles?: Role[]): SessionUser {
  const u = getSessionUser(event)
  if (!u) throw createError({ statusCode: 401, statusMessage: 'Требуется вход' })
  if (roles && !roles.includes(u.role)) throw createError({ statusCode: 403, statusMessage: 'Недостаточно прав' })
  return u
}

const forbid = () => createError({ statusCode: 403, statusMessage: 'Нет доступа к этим данным' })
export function assertClass(u: SessionUser, classId: number) { if (!canViewClassDetail(useDb(), u, classId)) throw forbid() }
export function assertStudent(u: SessionUser, studentId: number) { if (!canViewStudent(useDb(), u, studentId)) throw forbid() }
export function assertEditStudent(u: SessionUser, studentId: number) { if (!canEditStudent(useDb(), u, studentId)) throw forbid() }

export function intParam(v: unknown, name = 'id'): number {
  const n = typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v)) ? Number(v) : NaN
  if (!Number.isSafeInteger(n) || n <= 0) throw createError({ statusCode: 400, statusMessage: `Некорректный параметр ${name}` })
  return n
}

export function assertSubjectFor(subjectId: number, context: { classId: number } | { studentId: number }) {
  const db = useDb()
  const subject = db.prepare('SELECT institution_id FROM subjects WHERE id = ?').get(subjectId)
  if (!subject) throw createError({ statusCode: 404, statusMessage: 'Subject not found' })
  const target = 'classId' in context
    ? db.prepare('SELECT institution_id FROM classes WHERE id = ?').get(context.classId)
    : db.prepare('SELECT c.institution_id FROM students s JOIN classes c ON c.id = s.class_id WHERE s.id = ?').get(context.studentId)
  if (!target || subject.institution_id !== target.institution_id) throw forbid()
}


export function readPeriod(query: { from?: unknown; to?: unknown }) {
  const date = (value: unknown) => {
    if (value === undefined || value === '') return undefined
    if (typeof value !== 'string' || parseDate(value) !== value) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid date filter' })
    }
    return value
  }
  const from = date(query.from)
  const to = date(query.to)
  if (from && to && from > to) throw createError({ statusCode: 400, statusMessage: 'Invalid date range' })
  return { from, to }
}
