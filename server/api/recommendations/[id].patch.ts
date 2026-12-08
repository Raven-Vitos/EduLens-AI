export default defineEventHandler(async (event) => {
  const u = requireUser(event, ['admin', 'teacher'])
  const id = intParam(getRouterParam(event, 'id'))
  const db = useDb()
  const rec = db.prepare('SELECT student_id FROM recommendations WHERE id = ?').get(id) as any
  if (!rec) throw createError({ statusCode: 404, statusMessage: 'Не найдено' })
  assertEditStudent(u, rec.student_id)
  const body = await readBody<{ content?: any; status?: 'draft' | 'approved' }>(event)
  if (body?.content) {
    if (typeof body.content !== 'object' || typeof body.content.summary !== 'string') throw createError({ statusCode: 400, statusMessage: 'Некорректное содержание' })
    db.prepare("UPDATE recommendations SET content = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(body.content), id)
  }
  if (body?.status === 'approved' || body?.status === 'draft') {
    db.prepare("UPDATE recommendations SET status = ?, approved_by = ?, updated_at = datetime('now') WHERE id = ?").run(body.status, body.status === 'approved' ? u.id : null, id)
  }
  return { ok: true }
})
