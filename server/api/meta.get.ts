export default defineEventHandler((event) => {
  const u = requireUser(event)
  return getMeta(useDb(), u)
})
