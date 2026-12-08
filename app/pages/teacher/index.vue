<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-end gap-4">
      <div class="mr-auto"><h1 class="h1">{{ t('dash.title') }}</h1><p class="text-muted text-sm mt-1">{{ t('common.thresholdsNote') }}</p></div>
      <div class="flex flex-wrap gap-2 items-end no-print">
        <div><label class="label" for="f-class">{{ t('common.class') }}</label><select id="f-class" v-model.number="f.classId" class="input !w-28"><option v-for="c in meta?.classes" :key="c.id" :value="c.id">{{ c.name }}</option></select></div>
        <div><label class="label" for="f-sub">{{ t('common.subject') }}</label><select id="f-sub" v-model.number="f.subjectId" class="input !w-40"><option v-for="s in subjects" :key="s.id" :value="s.id">{{ display(s.name) }}</option></select></div>
        <div><label class="label" for="f-from">{{ t('common.from') }}</label><input id="f-from" v-model="f.from" type="date" class="input !w-40" /></div>
        <div><label class="label" for="f-to">{{ t('common.to') }}</label><input id="f-to" v-model="f.to" type="date" class="input !w-40" /></div>
        <a :href="`/api/export/class?${filterQuery}`" class="btn-ghost"><FileSpreadsheet :size="16" aria-hidden="true" />{{ t('common.export') }}</a>
        <NuxtLink :to="`/report/class?${filterQuery}`" class="btn-ghost"><Printer :size="16" aria-hidden="true" />{{ t('common.print') }}</NuxtLink>
      </div>
    </header>
    <StateBox :pending="pending && !d" :error="error" :retry="refresh">
      <template v-if="d">
        <nav class="flex flex-wrap gap-2 no-print" :aria-label="t('dash.title')">
          <a v-for="[id, title] in sections" :key="id" :href="'#' + id" class="btn-ghost !min-h-9">{{ t(title) }}</a>
        </nav>
        <section id="overview" class="grid grid-cols-2 lg:grid-cols-4 gap-3 scroll-mt-32" aria-label="KPI">
          <div class="card p-4"><p class="label">{{ t('common.average') }}</p><p class="text-3xl font-bold">{{ d.kpi.average.pct ?? '—' }}%</p><p class="text-xs text-muted">n={{ d.kpi.average.n }}</p></div>
          <div class="card p-4"><p class="label">{{ t('common.students') }}</p><p class="text-3xl font-bold">{{ d.kpi.students }}</p><p class="text-xs text-muted">{{ t('dash.observations') }}: {{ d.kpi.observations }}</p></div>
          <a href="#sup" class="card p-4 hover:border-brand"><p class="label">{{ t('dash.needSupport') }}</p><p class="text-3xl font-bold text-coral">{{ d.kpi.needSupport }}</p><p class="text-xs text-muted">{{ t('reason.repeat_topics') }} / {{ t('reason.decline') }}</p></a>
          <a href="#prob" class="card p-4 hover:border-brand"><p class="label">{{ t('dash.difficult') }}</p><p class="text-3xl font-bold text-amber">{{ d.kpi.difficultTopics }}</p><p class="text-xs text-muted">/ {{ d.topics.length }}</p></a>
        </section>

        <section class="card min-w-0 p-4 sm:p-5" aria-labelledby="hm">
          <div class="flex flex-wrap items-center gap-3 mb-3">
            <h2 id="hm" class="h2 scroll-mt-32 mr-auto">{{ t('dash.heatmap') }} · {{ d.class.name }} · {{ display(d.subject.name) }}</h2>
            <LevelLegend />
          </div>
          <p class="text-sm text-muted mb-3">{{ t('dash.heatmapHint') }}</p>
          <Heatmap :topics="d.topics" :students="d.students" @cell="openCell" />
        </section>

        <div class="grid lg:grid-cols-2 gap-5">
          <section class="card min-w-0 p-4 sm:p-5" aria-labelledby="dyn">
            <h2 id="dyn" class="h2 scroll-mt-32 mb-2">{{ t('dash.dynamics') }}</h2>
            <LineChart :label="t('dash.dynamics')" :series="[{ name: d.class.name, color: '#315CBB', points: d.dynamics }]" />
          </section>
          <section class="card min-w-0 p-4 sm:p-5" aria-labelledby="rank">
            <h2 id="rank" class="h2 mb-3">{{ t('dash.ranking') }}</h2>
            <ol class="space-y-2">
              <li v-for="(r, i) in d.ranking" :key="r.topicId" class="grid grid-cols-[1.25rem_minmax(0,1fr)_3rem_2.5rem] sm:grid-cols-[1.25rem_minmax(0,10rem)_minmax(3rem,1fr)_3rem_2.5rem] items-center gap-x-2 gap-y-1 text-sm">
                <span class="w-6 text-muted font-bold">{{ Number(i) + 1 }}</span>
                <span class="min-w-0 font-medium">{{ name(r.topicId) }}</span>
                <span class="row-start-2 col-start-2 col-span-3 sm:row-auto sm:col-auto h-2.5 bg-gray-soft rounded-full overflow-hidden"><span class="block h-full rounded-full" :style="{ width: r.pct + '%', background: col(r.level) }"></span></span>
                <b class="text-right">{{ r.pct }}%</b><span class="text-xs text-muted text-right">n={{ r.n }}</span>
              </li>
            </ol>
          </section>
        </div>

        <div class="grid lg:grid-cols-3 gap-5">
          <section class="card min-w-0 p-4 sm:p-5" aria-labelledby="prob">
            <h2 id="prob" class="h2 scroll-mt-32 mb-3">{{ t('dash.problem') }}</h2>
            <p v-if="!d.difficultTopics.length" class="text-sm text-muted">{{ t('dash.noProblem') }}</p>
            <ul class="space-y-3">
              <li v-for="s in d.difficultTopics" :key="s.topicId" class="rounded-xl p-3" :class="'lv-' + s.level">
                <p class="font-semibold">{{ name(s.topicId) }} — {{ s.pct }}%</p>
                <p class="text-xs"><b>{{ s.shareNeedRepeat }}%</b> {{ t('dash.shareRepeat') }} ({{ s.studentsNeedRepeat }}/{{ s.studentsWithData }}) · n={{ s.n }}</p>
              </li>
            </ul>
            <h3 class="label mt-4">{{ t('dash.errors') }}</h3>
            <ul class="text-sm space-y-1"><li v-for="e in d.errors.filter((e: any) => e.recurring).slice(0, 5)" :key="e.category" class="flex justify-between"><span>{{ display(e.category) }}</span><b>{{ e.count }}</b></li></ul>
          </section>
          <section class="card min-w-0 p-4 sm:p-5" aria-labelledby="sup">
            <h2 id="sup" class="h2 scroll-mt-32 mb-3">{{ t('dash.support') }}</h2>
            <p v-if="!support.length" class="text-sm text-muted">{{ t('dash.noSupport') }}</p>
            <ul class="space-y-2 max-h-96 overflow-y-auto">
              <li v-for="s in support" :key="s.id">
                <NuxtLink :to="`/teacher/students/${s.id}`" class="block rounded-xl border border-line p-3 hover:border-brand">
                  <span class="font-semibold">{{ s.code }} · {{ s.name }}</span>
                  <span class="flex flex-wrap gap-1 mt-1"><span v-for="r in s.support" :key="r" class="chip lv-consolidate">{{ t('reason.' + r) }}</span></span>
                  <span v-if="s.decline.declining" class="text-xs text-muted block mt-1">{{ s.decline.from }}% → {{ s.decline.to }}%</span>
                </NuxtLink>
              </li>
            </ul>
          </section>
          <section class="card min-w-0 p-4 sm:p-5" aria-labelledby="tr">
            <h2 id="tr" class="h2 mb-3">{{ t('dash.trend') }}</h2>
            <ul class="space-y-2 text-sm">
              <li v-for="tr in d.trends" :key="tr.topicId" class="flex items-center gap-2">
                <component :is="tr.trend === 'up' ? TrendingUp : tr.trend === 'down' ? TrendingDown : MoveRight" :size="16" :class="tr.trend === 'up' ? 'text-green' : tr.trend === 'down' ? 'text-coral' : 'text-muted'" aria-hidden="true" />
                <span class="flex-1">{{ name(tr.topicId) }}</span><span class="text-muted">{{ tr.first }}% → {{ tr.last }}%</span><b :class="tr.delta > 0 ? 'text-green' : tr.delta < 0 ? 'text-coral' : ''">{{ tr.delta > 0 ? '+' : '' }}{{ tr.delta }}</b>
              </li>
            </ul>
          </section>
        </div>
      </template>
    </StateBox>

    <div v-if="cell" class="fixed inset-0 z-40 bg-ink/40 grid place-items-center p-4" @click.self="cell = null" @keydown.esc="cell = null">
      <div class="card p-6 w-full max-w-xl fade-in" role="dialog" aria-modal="true" aria-labelledby="cell-title">
        <div class="flex items-start gap-3">
          <div class="mr-auto"><h2 id="cell-title" class="h2">{{ display(cell.topic.name) }}</h2><p class="text-sm text-muted">{{ cell.student.code }} · {{ cell.student.name }}</p></div>
          <button ref="closeBtn" class="btn-ghost !min-h-9 !px-3" :aria-label="t('common.close')" @click="cell = null"><X :size="16" /></button>
        </div>
        <StateBox :pending="cellPending" :error="null">
          <p v-if="!cellRows.length" class="mt-4 text-sm text-muted">{{ t('level.nodata') }} — {{ t('common.thresholdsNote') }}</p>
          <table v-else class="w-full text-sm mt-4">
            <thead><tr class="text-left text-xs text-muted"><th class="py-1">{{ t('field.date') }}</th><th>{{ t('field.work_type') }}</th><th>{{ t('field.score') }}</th><th>%</th><th>{{ t('field.error_category') }}</th></tr></thead>
            <tbody><tr v-for="r in cellRows" :key="r.id" class="border-t border-line"><td class="py-2">{{ r.date }}</td><td>{{ display(r.workType) }}</td><td>{{ r.score }}/{{ r.maxScore }}</td><td><span class="chip" :class="'lv-' + lvl(r.score / r.maxScore * 100)">{{ Math.round(r.score / r.maxScore * 100) }}%</span></td><td class="text-xs">{{ display(r.errorCategory) || '—' }}</td></tr></tbody>
          </table>
        </StateBox>
        <NuxtLink :to="`/teacher/students/${cell.student.id}`" class="btn-primary mt-4">{{ t('dash.open') }}</NuxtLink>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { FileSpreadsheet, Printer, X, TrendingUp, TrendingDown, MoveRight } from 'lucide-vue-next'
const { t, display } = useI18n()
const { data: meta } = await useFetch<any>('/api/meta')
const firstClass = meta.value?.classes?.[0]
const f = reactive({ classId: firstClass?.id ?? 1, subjectId: meta.value?.subjects?.find((s: any) => s.institutionId === firstClass?.institutionId)?.id ?? 1, from: '', to: '' })
const subjects = computed(() => {
  const cls = meta.value?.classes?.find((c: any) => c.id === f.classId)
  return (meta.value?.subjects ?? []).filter((s: any) => s.institutionId === cls?.institutionId)
})
watch(subjects, list => {
  if (!list.some((s: any) => s.id === f.subjectId)) f.subjectId = list[0]?.id ?? 1
}, { flush: 'sync' })
const filterQuery = computed(() => new URLSearchParams({
  classId: String(f.classId), subjectId: String(f.subjectId),
  ...(f.from ? { from: f.from } : {}), ...(f.to ? { to: f.to } : {})
}).toString())
const sections = [['overview', 'dash.overview'], ['hm', 'dash.heatmap'], ['dyn', 'dash.dynamics'], ['prob', 'dash.problem'], ['sup', 'dash.support']] as const
const { data: d, pending, error, refresh } = await useFetch<any>(() => `/api/classes/${f.classId}/dashboard`, { query: computed(() => ({ subjectId: f.subjectId, from: f.from || undefined, to: f.to || undefined })) })
const name = (id: number) => display(d.value?.topics.find((x: any) => x.id === id)?.name) || '?'
const col = (l: string) => ({ repeat: '#E4664F', consolidate: '#E0A021', confident: '#2E8B57' } as any)[l] ?? '#A5ADBA'
const lvl = (p: number) => p < 60 ? 'repeat' : p < 80 ? 'consolidate' : 'confident'
const support = computed(() => (d.value?.students ?? []).filter((s: any) => s.support.length))
const closeBtn = ref<HTMLButtonElement | null>(null)
const cell = shallowRef<any>(null); const cellRows = ref<any[]>([]); const cellPending = ref(false)
async function openCell(c: any) {
  cell.value = c; cellPending.value = true; cellRows.value = []
  await nextTick()
  closeBtn.value?.focus()
  try {
    const rows = await $fetch<any[]>(`/api/students/${c.student.id}/results`, { query: { topicId: c.topic.id, from: f.from || undefined, to: f.to || undefined } })
    if (cell.value === c) cellRows.value = rows
  } finally { if (cell.value === c) cellPending.value = false }
}
watch(() => [f.classId, f.subjectId, f.from, f.to], () => { cell.value = null })
</script>
