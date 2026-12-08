<template>
  <div class="min-h-screen flex flex-col">
    <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 btn-primary z-50">{{ t('a11y.skip') }}</a>
    <header class="no-print bg-white/90 backdrop-blur border-b border-line sticky top-0 z-30">
      <div class="max-w-7xl mx-auto px-4 h-16 flex items-center gap-4">
        <NuxtLink to="/" class="flex items-center gap-2 font-bold text-lg shrink-0" aria-label="EduLens AI">
          <span class="w-8 h-8 rounded-lg bg-brand grid place-items-center text-white"><ScanSearch :size="18" aria-hidden="true" /></span>
          <span>EduLens<span class="text-teal"> AI</span></span>
        </NuxtLink>
        <nav class="hidden lg:flex items-center gap-1 text-sm" aria-label="Main">
          <NuxtLink v-for="l in links" :key="l.to" :to="l.to" class="px-3 py-2 rounded-lg hover:bg-bg font-medium text-muted whitespace-nowrap" active-class="!text-brand bg-brand/5">{{ t(l.label) }}</NuxtLink>
        </nav>
        <div class="ml-auto flex items-center gap-2">
          <div class="flex rounded-lg border border-line overflow-hidden text-xs font-semibold" role="group" :aria-label="t('lang')">
            <button v-for="l in (['ru','kk'] as const)" :key="l" class="px-2.5 min-h-9" :class="lang === l ? 'bg-brand text-white' : 'bg-white text-muted'" :aria-pressed="lang === l" @click="setLang(l)">{{ l === 'ru' ? 'РУС' : 'ҚАЗ' }}</button>
          </div>
          <template v-if="user">
            <span class="hidden lg:block text-right leading-tight">
              <span class="block text-sm font-semibold">{{ user.name }}</span>
              <span class="block text-xs text-muted">{{ t('role.' + user.role) }}</span>
            </span>
            <button class="btn-ghost !min-h-9 !px-3" @click="logout"><LogOut :size="16" aria-hidden="true" /><span class="hidden sm:inline">{{ t('nav.logout') }}</span></button>
          </template>
          <NuxtLink v-else to="/login" class="btn-primary !min-h-9">{{ t('nav.login') }}</NuxtLink>
        </div>
      </div>
      <nav v-if="links.length" class="lg:hidden flex gap-1 px-3 pb-2 overflow-x-auto text-sm" aria-label="Mobile">
        <NuxtLink v-for="l in links" :key="l.to" :to="l.to" class="px-3 py-2 rounded-lg whitespace-nowrap text-muted font-medium" active-class="!text-brand bg-brand/5">{{ t(l.label) }}</NuxtLink>
      </nav>
    </header>
    <main id="main" class="flex-1 w-full max-w-7xl mx-auto px-4 py-6 md:py-8"><slot /></main>
    <footer class="no-print border-t border-line text-xs text-muted">
      <div class="max-w-7xl mx-auto px-4 py-4 flex flex-wrap gap-x-6 gap-y-1 justify-between">
        <span>EduLens AI · {{ t('brand.principle') }}</span>
        <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full" :class="ai.state === 'working' ? 'bg-teal' : 'bg-amber'"></span>{{ t('ai.' + ai.state) }}{{ ai.provider ? ' · ' + (ai.provider === 'openai' ? 'OpenAI' : 'Anthropic') : '' }}</span>
      </div>
    </footer>
  </div>
</template>
<script setup lang="ts">
import { ScanSearch, LogOut } from 'lucide-vue-next'
const { t, lang, setLang } = useI18n()
const { user, ai, logout } = useAuth()
const links = computed(() => {
  const r = user.value?.role
  const demo = { to: '/demo', label: 'nav.demo' }
  if (r === 'teacher') return [{ to: '/teacher', label: 'nav.dashboard' }, { to: '/teacher/import', label: 'nav.import' }, { to: '/teacher/assistant', label: 'nav.assistant' }, demo]
  if (r === 'admin') return [{ to: '/admin', label: 'nav.admin' }, { to: '/teacher', label: 'nav.dashboard' }, { to: '/manager', label: 'nav.overview' }, { to: '/teacher/import', label: 'nav.import' }, demo]
  if (r === 'student') return [{ to: '/student', label: 'nav.my' }]
  if (r === 'manager') return [{ to: '/manager', label: 'nav.overview' }, demo]
  return [demo]
})
</script>
