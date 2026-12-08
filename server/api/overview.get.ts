export default defineEventHandler((event) => {
  const u = requireUser(event, ['admin', 'manager'])
  return institutionOverview(useDb(), u.institutionId ?? 1)
})
