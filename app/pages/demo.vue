<template>
  <div class="space-y-3">
    <header class="fade-in">
      
      <h1 class="h1">{{ t('demo.title') }}</h1>
      <p class="text-muted mt-1 max-w-3xl">{{ t('demo.lead') }}</p>
    </header>
    <StateBox :pending="pending" :error="error" :retry="refresh">
      <div class="grid md:grid-cols-2 gap-5">
        <article v-for="p in data" :key="p.label" class="card p-4 fade-in">
          <div class="flex items-end justify-between">
            <div><p class="text-sm text-muted">{{ t('demo.student') }} {{ p.label === 'A' ? 'А' : 'Б' }}</p><p class="text-xs text-muted">{{ t('common.subject') }}: {{ display('Математика') }}</p></div>
            <div class="text-right"><p class="text-xs text-muted">{{ t('common.average') }}</p><p class="text-4xl font-bold tracking-tight">{{ p.average.pct }}%</p><p class="text-xs text-muted">n={{ p.average.n }}</p></div>
          </div>
          <div class="mt-3"><MasteryBars :topics="p.topics" :mastery="p.mastery" compact /></div>
          <div class="mt-3 rounded-xl p-3 border-l-4" :class="p.gaps[0]?.level === 'repeat' ? 'border-coral bg-coral-soft/50' : 'border-amber bg-amber-soft/50'">
            <p class="text-xs font-bold uppercase tracking-wide text-muted">{{ t('demo.priority') }}</p>
            <p class="font-bold text-lg">{{ display(p.recommendation.items[0]?.topic) }} — {{ p.recommendation.items[0]?.basis.value }}% <span class="text-sm font-normal text-muted">(n={{ p.recommendation.items[0]?.basis.n }})</span></p>
            <p class="text-sm mt-1">{{ p.recommendation.items[0]?.focus }}</p>
            <ul class="text-sm mt-1 list-disc pl-5"><li v-for="(e, i) in p.recommendation.items[0]?.exercises.slice(0, 1)" :key="i">{{ e.text }}</li></ul>
            <p v-if="p.errors[0]" class="text-xs mt-1 text-muted">{{ t('dash.errors') }}: «{{ display(p.errors[0].category) }}» × {{ p.errors[0].count }}</p>
          </div>
          <p class="text-[11px] text-muted mt-1">{{ t('rec.template') }}</p>
        </article>
      </div>
      <p class="card p-2 mt-2 text-center text-lg font-bold text-brand"><ArrowLeftRight :size="20" class="inline mr-2" aria-hidden="true" />{{ t('demo.verdict') }}</p>
      <div class="mt-3"><LevelLegend /></div>
    </StateBox>
  </div>
</template>
<script setup lang="ts">
import { ArrowLeftRight } from 'lucide-vue-next'
const { t, lang, display } = useI18n()
const { data, pending, error, refresh } = await useFetch<any[]>('/api/demo/pair', { query: computed(() => ({ lang: lang.value })) })
</script>
