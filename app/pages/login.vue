<template>
  <div class="max-w-4xl mx-auto grid md:grid-cols-2 gap-6 items-start fade-in">
    <form class="card p-6 md:p-8" @submit.prevent="submit" novalidate>
      <h1 class="text-2xl font-bold mb-6">{{ t('login.title') }}</h1>
      <label class="label" for="email">{{ t('login.email') }}</label>
      <input id="email" v-model="email" type="email" autocomplete="username" required class="input mb-4" />
      <label class="label" for="pw">{{ t('login.password') }}</label>
      <input id="pw" v-model="password" type="password" autocomplete="current-password" required class="input" />
      <p v-if="error" class="mt-3 text-sm text-coral font-semibold" role="alert">{{ error }}</p>
      <button class="btn-primary w-full mt-6 !min-h-12" :disabled="busy">{{ busy ? t('common.loading') : t('login.submit') }}</button>
    </form>
    <section class="card p-6" aria-labelledby="demo-acc">
      <h2 id="demo-acc" class="h2">{{ t('login.demo') }}</h2>
      <p class="text-sm text-muted mt-1 mb-4">{{ t('login.demoNote') }}</p>
      <ul class="space-y-2">
        <li v-for="a in accounts" :key="a.email">
          <button type="button" class="w-full text-left rounded-xl border border-line p-3 hover:border-brand hover:bg-brand/5 transition-colors" @click="fill(a)">
            <span class="font-semibold">{{ t('role.' + a.role) }}</span>
            <span class="block text-xs text-muted font-mono">{{ a.email }} · {{ a.password }}</span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>
<script setup lang="ts">
const { t } = useI18n()
const { refresh, home, user } = useAuth()
const route = useRoute()
const email = ref(''); const password = ref(''); const error = ref(''); const busy = ref(false)
const accounts = [
  { role: 'teacher', email: 'teacher@edulens.demo', password: 'Teacher2026!' },
  { role: 'student', email: 'student@edulens.demo', password: 'Student2026!' },
  { role: 'admin', email: 'admin@edulens.demo', password: 'Admin2026!' },
  { role: 'manager', email: 'manager@edulens.demo', password: 'Manager2026!' }
]
function fill(a: any) { email.value = a.email; password.value = a.password }
async function submit() {
  error.value = ''; busy.value = true
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: { email: email.value, password: password.value } })
    await refresh()
    const next = typeof route.query.next === 'string' && route.query.next.startsWith('/') && !route.query.next.startsWith('//') ? route.query.next : home(user.value?.role)
    await navigateTo(next)
  } catch (e: any) { error.value = e?.data?.statusMessage || e.message } finally { busy.value = false }
}
</script>
