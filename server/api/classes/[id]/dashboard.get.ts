export default defineEventHandler((event) => {
  const u = requireUser(event, ['admin', 'teacher'])
  const classId = intParam(getRouterParam(event, 'id'))
  assertClass(u, classId)
  const q = getQuery(event)
  const subjectId = intParam(q.subjectId ?? 1, 'subjectId')
  assertSubjectFor(subjectId, { classId })
  const { from, to } = readPeriod(q)
  const d = classDashboard(useDb(), classId, subjectId, from, to)
  if (!d) throw createError({ statusCode: 404, statusMessage: 'Не найдено' })
  return d
})
