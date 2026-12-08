export default defineEventHandler((event) => {
  const u = requireUser(event)
  const id = intParam(getRouterParam(event, 'id'))
  assertStudent(u, id)
  // Обучающийся видит только утверждённые преподавателем рекомендации
  return listRecommendations(useDb(), id, u.role === 'student')
})
