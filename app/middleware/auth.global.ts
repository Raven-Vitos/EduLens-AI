const RULES: Record<string, string[]> = { '/teacher': ['teacher', 'admin'], '/student': ['student'], '/admin': ['admin'], '/manager': ['manager', 'admin'], '/report': ['teacher', 'admin', 'student'] }
export default defineNuxtRouteMiddleware(async (to) => {
  const { user, loaded, refresh, home } = useAuth()
  if (!loaded.value) await refresh().catch(() => {})
  const rule = Object.entries(RULES).find(([p]) => to.path.startsWith(p))
  if (!rule) return
  if (!user.value) return navigateTo('/login?next=' + encodeURIComponent(to.fullPath))
  if (!rule[1].includes(user.value.role)) return navigateTo(home(user.value.role))
})
