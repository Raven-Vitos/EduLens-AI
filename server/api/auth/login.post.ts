import { verifyPassword } from '../../utils/password'
const attempts = new Map<string, { n: number; until: number }>()
export default defineEventHandler(async (event) => {
  const body = await readBody<{ email?: string; password?: string }>(event)
  const email = String(body?.email ?? '').trim().toLowerCase()
  const password = String(body?.password ?? '')
  const key = (getRequestIP(event) || 'ip') + ':' + email
  const now = Date.now()
  for (const [attemptKey, attempt] of attempts) if (attempt.until <= now) attempts.delete(attemptKey)
  const a = attempts.get(key)
  if (a && a.n >= 5 && a.until > Date.now()) throw createError({ statusCode: 429, statusMessage: 'Слишком много попыток. Повторите через минуту.' })
  const u = useDb().prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email) as any
  if (!u || !verifyPassword(password, u.password_hash)) {
    attempts.set(key, { n: (a?.n ?? 0) + 1, until: a?.until ?? now + 60000 })
    throw createError({ statusCode: 401, statusMessage: 'Неверный e-mail или пароль' })
  }
  attempts.delete(key)
  createSession(event, u.id)
  return getSessionUserById(u.id)
})
function getSessionUserById(id: number) {
  return useDb().prepare('SELECT id, email, name, role, institution_id AS institutionId, student_id AS studentId FROM users WHERE id = ?').get(id)
}
