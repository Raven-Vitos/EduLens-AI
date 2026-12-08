export default defineEventHandler((event) => {
  const u = requireUser(event, ['admin', 'teacher'])
  const classId = intParam(getRouterParam(event, 'id'))
  assertClass(u, classId)
  return useDb().prepare('SELECT id, code, display_name AS name FROM students WHERE class_id = ? ORDER BY code').all(classId)
})
