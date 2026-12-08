export default defineEventHandler((event) => {
  const u = requireUser(event, ['admin', 'teacher'])
  const id = intParam(getRouterParam(event, 'id'))
  const db = useDb()
  const rec = db.prepare('SELECT student_id FROM recommendations WHERE id = ?').get(id) as any
  if (!rec) throw createError({ statusCode: 404, statusMessage: 'Не найдено' })
  assertEditStudent(u, rec.student_id)
  db.prepare('DELETE FROM recommendations WHERE id = ?').run(id)
  return { ok: true }
})
