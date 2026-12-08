export interface Me { id: number; email: string; name: string; role: 'admin' | 'teacher' | 'student' | 'manager'; institutionId: number | null; studentId: number | null }
export function useAuth() {
  const user = useState<Me | null>('me', () => null)
  const ai = useState<{ enabled: boolean; provider: string | null; state: 'unconfigured' | 'unchecked' | 'working' | 'unavailable' }>('ai', () => ({ enabled: false, provider: null, state: 'unconfigured' }))
  const loaded = useState('me-loaded', () => false)
  async function refresh() {
    const headers = import.meta.server ? useRequestHeaders(['cookie']) : undefined
    const r = await $fetch<{ user: Me | null; ai: any }>('/api/auth/me', { headers })
    user.value = r.user; ai.value = r.ai; loaded.value = true
  }
  async function logout() { await $fetch('/api/auth/logout', { method: 'POST' }); user.value = null; await navigateTo('/login') }
  const home = (r?: string) => r === 'teacher' ? '/teacher' : r === 'student' ? '/student' : r === 'admin' ? '/admin' : r === 'manager' ? '/manager' : '/login'
  return { user, ai, loaded, refresh, logout, home }
}
