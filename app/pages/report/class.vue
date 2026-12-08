<template>
  <div class="space-y-4">
    <div class="no-print flex gap-2"><button class="btn-primary" @click="print"><Printer :size="16" aria-hidden="true" />{{ t('common.print') }}</button><NuxtLink to="/teacher" class="btn-ghost">← {{ t('dash.title') }}</NuxtLink></div>
    <StateBox :pending="pending" :error="error">
      <template v-if="d">
        <h1 class="text-2xl font-bold">EduLens AI · {{ d.class.name }} · {{ d.subject.name }}</h1>
        <p class="text-sm text-muted">{{ new Date().toLocaleDateString() }} · {{ t('common.average') }}: {{ d.kpi.average.pct }}% (n={{ d.kpi.average.n }}) · {{ t('common.thresholdsNote') }}</p>
        <LevelLegend />
        <section class="card p-4"><Heatmap :topics="d.topics" :students="d.students" /></section>
        <section class="card p-4"><h2 class="h2 mb-2">{{ t('dash.ranking') }}</h2>
          <table class="w-full text-sm"><tr v-for="s in d.topicStats" :key="s.topicId" class="border-t border-line"><td class="py-1">{{ display(d.topics.find((x: any) => x.id === s.topicId)?.name) }}</td><td>{{ s.pct ?? '—' }}%</td><td>n={{ s.n }}</td><td>{{ s.shareNeedRepeat ?? '—' }}% {{ t('dash.shareRepeat') }}</td></tr></table></section>
        <section class="card p-4"><h2 class="h2 mb-2">{{ t('dash.dynamics') }}</h2><LineChart :label="t('dash.dynamics')" :series="[{ name: d.class.name, color: '#315CBB', points: d.dynamics }]" /></section>
      </template>
    </StateBox>
  </div>
</template>
<script setup lang="ts">
import { Printer } from 'lucide-vue-next'
const { t, display } = useI18n()
const q = useRoute().query
const { data: d, pending, error } = await useFetch<any>(`/api/classes/${Number(q.classId) || 1}/dashboard`, { query: { subjectId: Number(q.subjectId) || 1, from: q.from, to: q.to } })
const print = () => window.print()
</script>
