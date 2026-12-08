<template>
  <article class="card p-5 fade-in">
    <header class="flex flex-wrap items-center gap-2 mb-3">
      <span class="chip" :class="rec.status === 'approved' ? 'lv-confident' : 'lv-consolidate'">{{ rec.status === 'approved' ? t('rec.approved') : t('rec.draft') }}</span>
      <span class="chip" :class="isAi ? 'bg-brand/10 text-brand' : 'bg-gray-soft text-muted'"><Sparkles v-if="isAi" :size="12" aria-hidden="true" />{{ isAi ? t('rec.ai') + ' · ' + (rec.source.split(':')[1] === 'openai' ? 'OpenAI' : 'Anthropic') : t('rec.template') }}</span>
      <span class="text-xs text-muted">{{ display(rec.subject) }} · {{ rec.updatedAt }}</span>
      <div v-if="editable" class="ml-auto flex gap-2 no-print">
        <button v-if="!editing" class="btn-ghost !min-h-9" @click="startEdit"><Pencil :size="14" aria-hidden="true" />{{ t('rec.edit') }}</button>
        <button class="btn !min-h-9" :class="rec.status === 'approved' ? 'btn-ghost' : 'btn-teal'" @click="$emit('status', rec.status === 'approved' ? 'draft' : 'approved')">
          <CheckCircle2 :size="14" aria-hidden="true" />{{ rec.status === 'approved' ? t('rec.unapprove') : t('rec.approve') }}</button>
        <button class="btn-ghost !min-h-9 !px-3" :aria-label="t('rec.delete')" @click="$emit('remove')"><Trash2 :size="14" aria-hidden="true" /></button>
      </div>
    </header>
    <template v-if="editing">
      <label class="label" for="rs">{{ t('rec.summary') }}</label>
      <textarea id="rs" v-model="draft.summary" class="input py-2 min-h-20"></textarea>
      <label class="label mt-3" for="ta">{{ t('rec.teacher') }}</label>
      <textarea id="ta" v-model="draft.teacherAdvice" class="input py-2 min-h-24"></textarea>
      <label class="label mt-3" for="pc">{{ t('rec.criteria') }}</label>
      <textarea id="pc" v-model="draft.progressCriteria" class="input py-2 min-h-20"></textarea>
      <div class="flex gap-2 mt-3"><button class="btn-primary" @click="save">{{ t('common.save') }}</button><button class="btn-ghost" @click="editing = false">{{ t('common.cancel') }}</button></div>
    </template>
    <template v-else>
      <p class="font-semibold text-base">{{ c.summary }}</p>
      <div class="grid md:grid-cols-2 gap-4 mt-4">
        <div v-if="c.observations?.length"><h4 class="label">{{ t('rec.observations') }}</h4><ul class="text-sm space-y-1 list-disc pl-5"><li v-for="(o, i) in c.observations" :key="i">{{ o }}</li></ul></div>
        <div v-if="c.hypotheses?.length"><h4 class="label">{{ t('rec.hypotheses') }}</h4><ul class="text-sm space-y-1 list-disc pl-5 text-muted italic"><li v-for="(o, i) in c.hypotheses" :key="i">{{ o }}</li></ul></div>
      </div>
      <div v-for="it in c.items" :key="it.topic" class="mt-4 rounded-xl border border-line p-4">
        <div class="flex flex-wrap items-center gap-2">
          <h4 class="font-bold">{{ display(it.topic) }}</h4>
          <span class="chip" :class="'lv-' + it.basis.level">{{ t('rec.basis') }}: {{ it.basis.value }}% · n={{ it.basis.n }} · {{ t('level.' + it.basis.level) }}</span>
        </div>
        <p class="text-sm text-muted mt-1">{{ t('rec.focus') }}: {{ it.focus }}</p>
        <ul class="text-sm mt-2 space-y-1">
          <li v-for="(e, i) in it.exercises" :key="i" class="flex gap-2"><span class="chip shrink-0" :class="e.level === 'basic' ? 'bg-teal/10 text-teal' : 'bg-brand/10 text-brand'">{{ t('rec.' + e.level) }}</span>{{ e.text }}</li>
        </ul>
      </div>
      <div v-if="c.plan?.length" class="mt-4">
        <h4 class="label">{{ t('rec.plan') }}</h4>
        <ol class="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <li v-for="p in c.plan" :key="p.session" class="rounded-xl bg-bg p-3 text-sm">
            <span class="text-xs font-bold text-teal">{{ t('rec.session') }} {{ p.session }}</span>
            <p class="font-semibold">{{ p.title }}</p>
            <ul class="mt-1 text-xs text-muted space-y-0.5"><li v-for="(a, i) in p.activities" :key="i">• {{ a }}</li></ul>
          </li>
        </ol>
      </div>
      <div class="grid md:grid-cols-2 gap-4 mt-4 text-sm">
        <div v-if="c.teacherAdvice?.length && showTeacher"><h4 class="label">{{ t('rec.teacher') }}</h4><ul class="space-y-1 list-disc pl-5"><li v-for="(o, i) in c.teacherAdvice" :key="i">{{ o }}</li></ul></div>
        <div v-if="c.progressCriteria?.length"><h4 class="label">{{ t('rec.criteria') }}</h4><ul class="space-y-1 list-disc pl-5"><li v-for="(o, i) in c.progressCriteria" :key="i">{{ o }}</li></ul></div>
      </div>
    </template>
  </article>
</template>
<script setup lang="ts">
import { Sparkles, Pencil, CheckCircle2, Trash2 } from 'lucide-vue-next'
const props = defineProps<{ rec: any; editable?: boolean; showTeacher?: boolean }>()
const emit = defineEmits<{ status: [string]; remove: []; save: [any] }>()
const { t, display } = useI18n()
const c = computed(() => props.rec.content)
const isAi = computed(() => String(props.rec.source).startsWith('ai'))
const editing = ref(false)
const draft = reactive({ summary: '', teacherAdvice: '', progressCriteria: '' })
function startEdit() { draft.summary = c.value.summary; draft.teacherAdvice = (c.value.teacherAdvice || []).join('\n'); draft.progressCriteria = (c.value.progressCriteria || []).join('\n'); editing.value = true }
function save() {
  const lines = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean)
  emit('save', { ...c.value, summary: draft.summary, teacherAdvice: lines(draft.teacherAdvice), progressCriteria: lines(draft.progressCriteria) })
  editing.value = false
}
</script>
