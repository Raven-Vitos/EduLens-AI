<template>
  <div class="space-y-6">
    <header><h1 class="h1">{{ t('overview.title') }}</h1><p class="text-muted text-sm mt-1">{{ t('overview.lead') }} {{ t('common.thresholdsNote') }}</p></header>
    <StateBox :pending="pending && !d" :error="error" :retry="refresh">
      <template v-if="d">
        <section class="grid md:grid-cols-2 gap-4">
          <article v-for="c in d.cells" :key="c.classId + '-' + c.subjectId" class="card p-5 fade-in">
            <div class="flex items-end justify-between"><div><p class="text-xs text-muted">{{ display(c.subjectName) }}</p><h2 class="text-xl font-bold">{{ c.className }}</h2></div>
              <div class="text-right"><p class="text-3xl font-bold">{{ c.average.pct ?? '—' }}%</p><p class="text-xs text-muted">n={{ c.observations }} · {{ c.students }} {{ t('common.students').toLowerCase() }}</p></div></div>
            <div class="flex flex-wrap gap-1 mt-3">
              <span v-for="tp in c.topics" :key="tp.topic" class="chip" :class="'lv-' + tp.level" :title="`n=${tp.n}`">{{ display(tp.topic) }} {{ tp.pct ?? '—' }}%</span>
            </div>
            <p v-if="c.hardestTopic" class="text-sm mt-3">{{ t('overview.hardest') }}: <b>{{ display(c.hardestTopic.topic) }}</b> — {{ c.hardestTopic.pct }}% · {{ c.hardestTopic.shareNeedRepeat }}% {{ t('dash.shareRepeat') }}</p>
            <p class="text-sm text-muted">{{ t('dash.needSupport') }}: {{ c.needSupport }}</p>
          </article>
        </section>
        <section class="card p-5">
          <h2 class="h2 mb-2">{{ t('dash.dynamics') }}</h2>
          <LineChart :label="t('dash.dynamics')" :series="d.cells.map((c: any, i: number) => ({ name: c.className + ' · ' + display(c.subjectName), color: ['#315CBB','#168C80','#E0A021','#E4664F'][i % 4], points: c.dynamics }))" />
        </section>
      </template>
    </StateBox>
  </div>
</template>
<script setup lang="ts">
const { t, display } = useI18n()
const { data: d, pending, error, refresh } = await useFetch<any>('/api/overview')
</script>
