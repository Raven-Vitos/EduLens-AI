<template>
  <div class="space-y-6">
    <header><h1 class="h1">{{ t('import.title') }}</h1><p class="text-muted text-sm mt-1">{{ t('import.note') }}</p></header>
    <div class="grid lg:grid-cols-2 gap-5">
      <section class="card min-w-0 p-5" aria-labelledby="imp">
        <h2 id="imp" class="h2 mb-3">CSV / XLSX</h2>
        <div class="flex flex-wrap gap-2 mb-4">
          <a href="/api/import/template?format=csv" class="btn-ghost"><Download :size="16" aria-hidden="true" />{{ t('import.template') }} CSV</a>
          <a href="/api/import/template?format=xlsx" class="btn-ghost"><Download :size="16" aria-hidden="true" />{{ t('import.template') }} XLSX</a>
        </div>
        <label class="label" for="file">{{ t('import.file') }}</label>
        <input id="file" type="file" :disabled="busy" accept=".csv,.xlsx" class="input py-2" @change="onFile" />
        <button class="btn-primary mt-3" :disabled="!file || busy" @click="preview"><Eye :size="16" aria-hidden="true" />{{ t('import.preview') }}</button>
        <p v-if="msg" class="mt-3 text-sm rounded-xl p-3" :class="msgOk ? 'bg-green-soft' : 'bg-coral-soft'" role="status">{{ msg }}</p>
      </section>
      <section class="card min-w-0 p-5" aria-labelledby="man">
        <h2 id="man" class="h2 mb-3">{{ t('import.manual') }}</h2>
        <form class="grid sm:grid-cols-2 gap-3" @submit.prevent="addManual">
          <div><label class="label" for="m-st">{{ t('field.student_code') }}</label><select id="m-st" v-model="m.student_code" class="input" required><option v-for="s in students" :key="s.id" :value="s.code">{{ s.code }} · {{ display(s.name) }}</option></select></div>
          <div><label class="label" for="m-sub">{{ t('field.subject') }}</label><select id="m-sub" v-model="m.subject" class="input"><option v-for="s in manualSubjects" :key="s.id" :value="s.name">{{ display(s.name) }}</option></select></div>
          <div><label class="label" for="m-top">{{ t('field.topic') }}</label><select id="m-top" v-model="m.topic" class="input" required><option disabled value="">—</option><option v-for="tp in topicsOfSubject" :key="tp.id" :value="tp.name">{{ display(tp.name) }}</option></select></div>
          <div><label class="label" for="m-date">{{ t('field.date') }}</label><input id="m-date" v-model="m.date" type="date" class="input" /></div>
          <div><label class="label" for="m-sc">{{ t('field.score') }}</label><input id="m-sc" v-model="m.score" inputmode="decimal" class="input" /></div>
          <div><label class="label" for="m-max">{{ t('field.max_score') }}</label><input id="m-max" v-model="m.max_score" inputmode="decimal" class="input" /></div>
          <div><label class="label" for="m-wt">{{ t('field.work_type') }}</label><input id="m-wt" v-model="m.work_type" class="input" /></div>
          <div><label class="label" for="m-err">{{ t('field.error_category') }}</label><input id="m-err" v-model="m.error_category" class="input" /></div>
          <div><label class="label" for="m-att">{{ t('field.attendance') }}</label><select id="m-att" v-model="m.attendance" class="input"><option value="">—</option><option value="present">{{ t('attendance.present') }}</option><option value="late">{{ t('attendance.late') }}</option><option value="absent">{{ t('attendance.absent') }}</option></select></div>
          <div><label class="label" for="m-id">{{ t('field.work_id') }}</label><input id="m-id" v-model="m.work_id" class="input" maxlength="120" /></div>
          <div class="flex items-end"><button class="btn-teal w-full" :disabled="busy"><Plus :size="16" aria-hidden="true" />{{ t('import.add') }}</button></div>
        </form>
        <ul v-if="manualErrors.length" class="mt-3 text-sm text-coral" role="alert"><li v-for="(e, i) in manualErrors" :key="i">{{ t('field.' + e.field) }}: {{ t('err.' + e.code) }} <span v-if="e.value">({{ e.value }})</span></li></ul>
      </section>
    </div>

    <section v-if="pv" class="card min-w-0 p-5 fade-in" aria-labelledby="pv">
      <div class="flex flex-wrap items-center gap-3 mb-3">
        <h2 id="pv" class="h2 mr-auto">{{ t('import.preview') }}: {{ pv.total }}</h2>
        <span class="chip lv-confident">{{ t('import.valid') }}: {{ pv.valid.length }}</span>
        <span class="chip lv-repeat">{{ t('import.invalid') }}: {{ pv.invalid }}</span>
        <span class="chip lv-consolidate">{{ t('import.duplicates') }}: {{ pv.duplicates }}</span>
        <button class="btn-primary" :disabled="!pv.valid.length || busy" @click="commit"><Upload :size="16" aria-hidden="true" />{{ t('import.commit') }} ({{ pv.valid.length }})</button>
      </div>
      <p v-if="pv.missingColumns.length" class="text-sm rounded-xl bg-coral-soft p-3 mb-3" role="alert">{{ t('import.missing') }}: {{ pv.missingColumns.join(', ') }}</p>
      <div v-if="pv.errors.length" class="mb-4 max-h-60 overflow-y-auto">
        <table class="w-full text-sm"><thead><tr class="text-left text-xs text-muted"><th>{{ t('import.line') }}</th><th>{{ t('import.field') }}</th><th>{{ t('import.problem') }}</th></tr></thead>
          <tbody><tr v-for="(e, i) in pv.errors" :key="i" class="border-t border-line"><td class="py-1.5">{{ e.line }}</td><td>{{ t('field.' + e.field) }}</td><td class="text-coral">{{ t('err.' + e.code) }} <span v-if="e.value" class="text-muted">«{{ e.value }}»</span></td></tr></tbody></table>
      </div>
      <div class="overflow-x-auto max-h-80">
        <table class="w-full text-sm"><thead><tr class="text-left text-xs text-muted"><th>{{ t('import.line') }}</th><th v-for="c in cols" :key="c">{{ t('field.' + c) }}</th></tr></thead>
          <tbody><tr v-for="(r, i) in pv.rows.slice(0, 100)" :key="i" class="border-t border-line" :class="badLines.has(Number(i) + 2) ? 'bg-coral-soft/60' : ''"><td class="py-1.5">{{ Number(i) + 2 }}</td><td v-for="c in cols" :key="c">{{ c === 'attendance' && r[c] ? t('attendance.' + r[c]) : display(String(r[c] ?? '')) }}</td></tr></tbody></table>
      </div>
    </section>
  </div>
</template>
<script setup lang="ts">
import { calendarDate } from '../../../shared/importValidation'
import { Download, Eye, Upload, Plus } from 'lucide-vue-next'
const { t, display } = useI18n()
const cols = ['student_code', 'subject', 'topic', 'date', 'score', 'max_score', 'work_type', 'error_category', 'attendance', 'work_id']
const { data: meta } = await useFetch<any>('/api/meta')
const students = ref<any[]>([])
onMounted(async () => {
  for (const c of meta.value?.classes ?? []) {
    const rows = await $fetch<any[]>(`/api/classes/${c.id}/students`)
    students.value.push(...rows.map(s => ({ ...s, institutionId: c.institutionId })))
  }
})
const file = ref<File | null>(null); const pv = ref<any>(null); const busy = ref(false); const msg = ref(''); const msgOk = ref(true)
const badLines = computed(() => new Set((pv.value?.errors ?? []).map((e: any) => e.line)))
function onFile(e: Event) { file.value = (e.target as HTMLInputElement).files?.[0] ?? null; pv.value = null; msg.value = '' }
async function preview() {
  if (!file.value) return
  busy.value = true; msg.value = ''
  try { const fd = new FormData(); fd.append('file', file.value); pv.value = await $fetch('/api/import/preview', { method: 'POST', body: fd }) }
  catch (e: any) { msg.value = e?.data?.statusMessage || e.message; msgOk.value = false } finally { busy.value = false }
}
async function commit() {
  busy.value = true
  try { const r = await $fetch<any>('/api/import/commit', { method: 'POST', body: { rows: pv.value.rows } }); msg.value = `${t('import.done')}: ${r.inserted}. ${t('import.skipped')}: ${r.skipped}. ${t('import.invalid')}: ${r.invalid}`; msgOk.value = true; pv.value = null }
  catch (e: any) { msg.value = e?.data?.statusMessage || e.message; msgOk.value = false } finally { busy.value = false }
}
const m = reactive({ student_code: '', subject: 'Математика', topic: 'Проценты', date: calendarDate(), score: '', max_score: '20', work_type: 'Тест', error_category: '', attendance: 'present', work_id: '' })
const manualSubjects = computed(() => {
  const institutionId = students.value.find(s => s.code === m.student_code)?.institutionId ?? meta.value?.classes?.[0]?.institutionId
  return (meta.value?.subjects ?? []).filter((s: any) => s.institutionId === institutionId)
})
const topicsOfSubject = computed(() => {
  const subject = manualSubjects.value.find((s: any) => s.name === m.subject)
  return (meta.value?.topics ?? []).filter((tp: any) => tp.subjectId === subject?.id)
})
watch(() => m.student_code, () => {
  if (!manualSubjects.value.some((s: any) => s.name === m.subject)) m.subject = manualSubjects.value[0]?.name ?? ''
  if (!topicsOfSubject.value.some((topic: any) => topic.name === m.topic)) m.topic = ''
})
watch(() => m.subject, () => { m.topic = '' })
const manualErrors = ref<any[]>([])
async function addManual() {
  busy.value = true; manualErrors.value = []
  try {
    const r = await $fetch<any>('/api/import/commit', { method: 'POST', body: { rows: [{ ...m }] } })
    if (r.errors.length) manualErrors.value = r.errors
    else { msg.value = `${t('import.done')}: ${r.inserted}. ${t('import.skipped')}: ${r.skipped}. ${t('import.invalid')}: ${r.invalid}`; msgOk.value = true; m.score = ''; m.error_category = ''; m.work_id = '' }
  } catch (e: any) { msg.value = e?.data?.statusMessage || e.message; msgOk.value = false } finally { busy.value = false }
}
</script>
