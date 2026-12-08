<template>
  <div class="space-y-5 max-w-4xl">
    <header class="flex flex-wrap items-end gap-3">
      <div class="mr-auto"><h1 class="h1">{{ t('chat.title') }}</h1><p class="text-sm text-muted mt-1">{{ t('chat.note') }}</p></div>
      <div><label class="label" for="c-cls">{{ t('common.class') }}</label><select id="c-cls" v-model.number="classId" class="input !w-28"><option v-for="c in meta?.classes" :key="c.id" :value="c.id">{{ c.name }}</option></select></div>
      <div><label class="label" for="c-sub">{{ t('common.subject') }}</label><select id="c-sub" v-model.number="subjectId" class="input !w-40"><option v-for="s in subjects" :key="s.id" :value="s.id">{{ display(s.name) }}</option></select></div>
    </header>
    <div class="flex flex-wrap gap-2">
      <button v-for="q in ['chat.q1','chat.q2','chat.q3','chat.q4']" :key="q" class="btn-ghost !min-h-9 text-left" @click="ask(t(q))">{{ t(q) }}</button>
    </div>
    <div class="card p-5 space-y-4 min-h-64" aria-live="polite">
      <div v-for="(m, i) in msgs" :key="i" class="fade-in" :class="m.role === 'user' ? 'flex justify-end' : ''">
        <div v-if="m.role === 'user'" class="bg-brand text-white rounded-2xl rounded-br-sm px-4 py-2 max-w-[80%]">{{ m.text }}</div>
        <div v-else class="max-w-[95%]">
          <p v-if="m.mode" class="chip mb-1" :class="m.mode === 'ai' ? 'bg-brand/10 text-brand' : 'bg-gray-soft text-muted'"><Sparkles v-if="m.mode === 'ai'" :size="12" aria-hidden="true" />{{ m.mode === 'ai' ? t('rec.ai') + ' · ' + (m.provider === 'openai' ? 'OpenAI' : 'Anthropic') : t('rec.rulesMode') }}</p>
          <div class="bg-bg rounded-2xl rounded-bl-sm px-4 py-3 whitespace-pre-line text-sm leading-relaxed">{{ m.text }}</div>
          <p v-if="m.note" class="text-xs text-amber mt-1">{{ m.note }}</p>
          <details v-if="m.basis" class="mt-1 text-xs text-muted"><summary class="cursor-pointer">{{ t('chat.basis') }}</summary>
            <table class="mt-2 w-full"><tr v-for="tp in m.basis.topics" :key="tp.topic" class="border-t border-line"><td class="py-1">{{ tp.topic }}</td><td>{{ tp.mastery_pct ?? '—' }}%</td><td>n={{ tp.observations }}</td><td>{{ tp.share_need_repeat_pct ?? '—' }}% {{ t('dash.shareRepeat') }}</td></tr></table>
          </details>
        </div>
      </div>
      <p v-if="busy" class="text-sm text-muted" role="status">{{ t('common.loading') }}</p>
    </div>
    <form class="flex gap-2" @submit.prevent="ask(q)">
      <label for="q" class="sr-only">{{ t('chat.placeholder') }}</label>
      <input id="q" v-model="q" class="input" :placeholder="t('chat.placeholder')" maxlength="500" />
      <button class="btn-primary" :disabled="busy || !q.trim()"><Send :size="16" aria-hidden="true" />{{ t('chat.send') }}</button>
    </form>
  </div>
</template>
<script setup lang="ts">
import { Send, Sparkles } from 'lucide-vue-next'
const { t, lang, display } = useI18n()
const { ai } = useAuth()
const { data: meta } = await useFetch<any>('/api/meta')
const classId = ref(meta.value?.classes?.[0]?.id ?? 1)
const subjects = computed(() => {
  const cls = meta.value?.classes?.find((c: any) => c.id === classId.value)
  return (meta.value?.subjects ?? []).filter((s: any) => s.institutionId === cls?.institutionId)
})
const subjectId = ref(subjects.value[0]?.id ?? 1)
watch(subjects, list => {
  if (!list.some((s: any) => s.id === subjectId.value)) subjectId.value = list[0]?.id ?? 1
}, { flush: 'sync' })
const q = ref(''); const busy = ref(false)
const msgs = ref<any[]>([])
let context = 0
watch([classId, subjectId, lang], () => { context++; msgs.value = []; busy.value = false }, { flush: 'sync' })
async function ask(question: string) {
  if (!question.trim() || busy.value) return
  const requestContext = context
  msgs.value.push({ role: 'user', text: question }); q.value = ''; busy.value = true
  try {
    const r = await $fetch<any>('/api/ai/chat', { method: 'POST', body: { question, classId: classId.value, subjectId: subjectId.value, lang: lang.value } })
    ai.value = r.aiStatus
    if (context !== requestContext) return
    msgs.value.push({ role: 'ai', text: r.answer, mode: r.mode, provider: r.provider, note: r.note, basis: r.basis })
  } catch (e: any) { if (context === requestContext) msgs.value.push({ role: 'ai', text: e?.data?.statusMessage || e.message }) } finally { if (context === requestContext) busy.value = false }
}
</script>
