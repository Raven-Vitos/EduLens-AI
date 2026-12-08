export default defineEventHandler((event) => {
  const u = requireUser(event)
  const id = intParam(getRouterParam(event, 'id'))
  assertStudent(u, id)
  const query = getQuery(event)
  const { from, to } = readPeriod(query)
  return resultDetail(useDb(), id, intParam(query.topicId, 'topicId'), from, to)
})
