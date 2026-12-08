export default defineEventHandler((event) => {
  const u = requireUser(event)
  const id = intParam(getRouterParam(event, 'id'))
  assertStudent(u, id)
  const q = getQuery(event)
  const a = studentAnalytics(useDb(), id, q.subjectId ? intParam(q.subjectId, 'subjectId') : undefined)
  if (!a) throw createError({ statusCode: 404, statusMessage: 'Не найдено' })
  return a
})
