<template>
  <StateBox :pending="pending && !data" :error="error" :retry="refresh">
    <div v-if="data" class="space-y-6">
      <header class="flex flex-wrap items-end gap-3">
        <div class="mr-auto">
          <NuxtLink v-if="teacher" to="/teacher" class="text-sm text-brand no-print">← {{ t('dash.title') }}</NuxtLink>
          <h1 class="h1">{{ data.student.name }}</h1>
          <p class="text-muted">{{ data.student.code }} · {{ t('common.class') }} {{ data.student.className }}</p>
        </div>
        <div class="flex flex-wrap gap-2 no-print">
          <div class="flex rounded-xl border border-line overflow-hidden" role="tablist">
            <button v-for="s in data.subjects" :key="s.subject.id" role="tab" :aria-selected="sid === s.subject.id" class="px-4 min-h-11 text-sm font-semibold" :class="sid === s.subject.id ? 'bg-brand text-white' : 'bg-white'" @click="sid = s.subject.id">{{ display(s.subject.name) }}</button>
          </div>
          <a :href="`/api/export/student?studentId=${studentId}`" class="btn-ghost"><FileSpreadsheet :size="16" aria-hidden="true" />{{ t('common.export') }}</a>
          <NuxtLink :to="`/report/student/${studentId}`" class="btn-ghost"><Printer :size="16" aria-hidden="true" />{{ t('common.print') }}</NuxtLink>
        </div>
      </header>
      <template v-if="cur">
        <div class="grid lg:grid-cols-3 gap-5">
          <section class="card p-5 lg:col-span-1" aria-labelledby="map">
            <div class="flex items-end justify-between mb-4"><h2 id="map" class="h2">{{ t('student.map') }}</h2><div class="text-right"><p class="text-xs text-muted">{{ t('common.average') }}</p><p class="text-2xl font-bold">{{ cur.average.pct ?? '—' }}%</p><p class="text-[11px] text-muted">n={{ cur.average.n }}</p></div></div>
            <MasteryBars :topics="cur.topics" :mastery="cur.mastery" />
          </section>
          <section class="card p-5 lg:col-span-2 space-y-5" aria-labelledby="gaps">
            <div>
              <h2 id="gaps" class="h2 mb-3">{{ t('student.gaps') }}</h2>
              <p v-if="!cur.gaps.length" class="text-sm text-muted">{{ t('student.noGaps') }}</p>
              <ul class="grid sm:grid-cols-2 gap-2">
                <li v-for="g in cur.gaps" :key="g.topicId" class="rounded-xl p-3" :class="'lv-' + g.level">
                  <p class="font-semibold">{{ g.topic }} — {{ g.pct }}%</p>
                  <p class="text-xs">{{ t('level.' + g.level) }} · n={{ g.n }} <span v-if="g.lowConfidence">· {{ t('student.lowConf') }}</span></p>
                </li>
              </ul>
            </div>
            <div class="grid sm:grid-cols-2 gap-4">
              <div>
                <h3 class="label">{{ t('dash.errors') }}</h3>
                <ul class="text-sm space-y-1"><li v-for="e in cur.errors" :key="e.category" class="flex justify-between gap-2"><span>{{ display(e.category) }} <span v-if="e.recurring" class="chip lv-consolidate">×{{ e.count }}</span></span><span class="text-xs text-muted">{{ e.topics.join(', ') }}</span></li></ul>
                <p v-if="!cur.errors.length" class="text-sm text-muted">—</p>
              </div>
              <div>
                <h3 class="label">{{ t('student.decline') }}</h3>
                <p class="text-sm font-semibold" :class="cur.decline.declining ? 'text-coral' : 'text-green'">{{ cur.decline.declining ? `${cur.decline.from}% → ${cur.decline.to}% (−${cur.decline.drop} ${t('common.pp')})` : t('student.noDecline') }}</p>
                <p class="text-xs text-muted">{{ t('student.declineRule') }} · n={{ cur.decline.observations }}</p>
              </div>
            </div>
            <div>
              <h3 class="label">{{ t('student.dynamics') }}</h3>
              <LineChart :label="t('student.dynamics')" :series="[{ name: cur.subject.name, color: '#168C80', points: cur.dynamics }]" />
            </div>
          </section>
        </div>

        <section v-if="teacher" class="card p-5 no-print" aria-labelledby="an">
          <div class="flex flex-wrap items-center gap-3"><h2 id="an" class="h2 mr-auto">{{ t('rec.analyze') }}</h2><button class="btn-ghost" :disabled="anBusy" @click="analyze"><Brain :size="16" aria-hidden="true" />{{ anBusy ? t('common.loading') : t('rec.analyzeBtn') }}</button></div>
          <div v-if="an" class="grid md:grid-cols-2 gap-4 mt-3 text-sm fade-in">
            <p class="md:col-span-2 chip w-fit" :class="an.mode === 'ai' ? 'bg-brand/10 text-brand' : 'bg-gray-soft text-muted'">{{ an.mode === 'ai' ? t('rec.ai') + ' · ' + (an.provider === 'openai' ? 'OpenAI' : 'Anthropic') : t('rec.rulesMode') }}</p>
            <div><h3 class="label">{{ t('rec.observations') }}</h3><ul class="list-disc pl-5 space-y-1"><li v-for="(o, i) in an.observations" :key="i">{{ o }}</li></ul></div>
            <div><h3 class="label">{{ t('rec.hypotheses') }}</h3><ul class="list-disc pl-5 space-y-1 italic text-muted"><li v-for="(o, i) in an.hypotheses" :key="i">{{ o }}</li></ul></div>
          </div>
        </section>

        <section aria-labelledby="recs" class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <h2 id="recs" class="h2 mr-auto">{{ teacher ? t('student.recs') : t('student.plan') }}</h2>
            <template v-if="teacher">
              <button class="btn-ghost no-print" :disabled="genBusy" @click="generate('template')"><ListChecks :size="16" aria-hidden="true" />{{ t('rec.generateTemplate') }}</button>
              <button class="btn-primary no-print" :disabled="genBusy" @click="generate('ai')"><Sparkles :size="16" aria-hidden="true" />{{ genBusy ? t('common.loading') : t('rec.generateAi') }}</button>
            </template>
          </div>
          <p v-if="note" class="text-sm rounded-xl bg-amber-soft p-3" role="status">{{ note }}</p>
          <p v-if="!recsFor.length" class="text-sm text-muted card p-5">{{ t('student.noRecs') }}</p>
          <RecCard v-for="r in recsFor" :key="r.id" :rec="r" :editable="teacher" :show-teacher="teacher" @status="(s) => patch(r.id, { status: s })" @save="(c) => patch(r.id, { content: c })" @remove="remove(r.id)" />
        </section>
      </template>
    </div>
  </StateBox>
</template>
<script setup lang="ts">
import { FileSpreadsheet, Printer, Sparkles, ListChecks, Brain } from 'lucide-vue-next'
const props = defineProps<{ studentId: number; teacher?: boolean }>()
const { t, lang, display } = useI18n()
const { ai } = useAuth()
const { data, pending, error, refresh } = await useFetch<any>(() => `/api/students/${props.studentId}`)
const { data: recs, refresh: refreshRecs } = await useFetch<any[]>(() => `/api/students/${props.studentId}/recommendations`)
const sid = ref<number>(data.value?.subjects?.[0]?.subject.id ?? 1)
const cur = computed(() => data.value?.subjects.find((s: any) => s.subject.id === sid.value))
const recsFor = computed(() => (recs.value ?? []).filter((r: any) => r.subjectId === sid.value))
const genBusy = ref(false); const note = ref(''); const an = ref<any>(null); const anBusy = ref(false)
let context = 0
watch(() => [props.studentId, sid.value, lang.value], () => {
  context++
  an.value = null
  note.value = ''
  anBusy.value = false
}, { flush: 'sync' })
async function generate(mode: 'template' | 'ai') {
  const requestContext = context
  genBusy.value = true; note.value = ''
  try { const r = await $fetch<any>(`/api/students/${props.studentId}/recommendations`, { method: 'POST', body: { subjectId: sid.value, mode, lang: lang.value } }); ai.value = r.aiStatus; if (context === requestContext) note.value = r.note ?? ''; await refreshRecs() }
  catch (e: any) { if (context === requestContext) note.value = e?.data?.statusMessage || e.message } finally { genBusy.value = false }
}
async function analyze() {
  const requestContext = context
  anBusy.value = true
  try {
    const response = await $fetch<any>('/api/ai/analyze', { method: 'POST', body: { studentId: props.studentId, subjectId: sid.value, lang: lang.value } })
    ai.value = response.aiStatus
    if (context === requestContext) an.value = response
  } catch (e: any) {
    if (context === requestContext) note.value = e?.data?.statusMessage || e.message
  } finally { if (context === requestContext) anBusy.value = false }
}
async function patch(id: number, body: any) { await $fetch(`/api/recommendations/${id}`, { method: 'PATCH', body }); await refreshRecs() }
async function remove(id: number) { await $fetch(`/api/recommendations/${id}`, { method: 'DELETE' }); await refreshRecs() }
</script>
