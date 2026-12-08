<template>
  <div class="overflow-x-auto max-w-full">
    <table class="w-full border-separate border-spacing-1 text-sm min-w-[640px]">
      <caption class="sr-only">{{ t('dash.heatmap') }}</caption>
      <thead>
        <tr>
          <th scope="col" class="text-left text-xs font-semibold text-muted px-2 py-1 sticky left-0 bg-white z-10">{{ t('demo.student') }}</th>
          <th scope="col" class="text-xs font-semibold text-muted px-1 w-20">{{ t('common.average') }}</th>
          <th v-for="tp in topics" :key="tp.id" scope="col" class="text-xs font-semibold text-ink px-1 py-1 align-bottom max-w-28 leading-tight">{{ display(tp.name) }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="s in students" :key="s.id">
          <th scope="row" class="text-left px-2 py-1 font-medium whitespace-nowrap sticky left-0 bg-white z-10">
            <NuxtLink :to="`/teacher/students/${s.id}`" class="hover:text-brand underline-offset-2 hover:underline">
              <span class="text-muted text-xs mr-1">{{ s.code }}</span>{{ s.name }}
            </NuxtLink>
            <span v-if="s.support?.length" class="ml-1 inline-block w-2 h-2 rounded-full bg-coral align-middle" :title="t('dash.needSupport')"><span class="sr-only">{{ t('dash.needSupport') }}</span></span>
          </th>
          <td class="text-center text-xs font-semibold rounded-lg" :class="'lv-' + s.average.level">{{ s.average.pct ?? '—' }}<span v-if="s.average.pct !== null">%</span></td>
          <td v-for="tp in topics" :key="tp.id" class="p-0">
            <button class="cell w-full rounded-lg min-h-11 px-1 text-center leading-tight" :class="'lv-' + (m(s, tp.id)?.level ?? 'nodata')"
              :aria-label="`${s.code}, ${display(tp.name)}: ${m(s, tp.id) ? m(s, tp.id).pct + '%, ' + m(s, tp.id).n + ' ' + t('common.n') : t('level.nodata')}`"
              @click="$emit('cell', { student: s, topic: tp })">
              <span class="block font-bold">{{ m(s, tp.id) ? Math.round(m(s, tp.id).pct) + '%' : '—' }}</span>
              <span class="block text-[10px] opacity-75">n={{ m(s, tp.id)?.n ?? 0 }}</span>
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
<script setup lang="ts">
defineProps<{ topics: { id: number; name: string }[]; students: any[] }>()
defineEmits<{ cell: [{ student: any; topic: any }] }>()
const { t, display } = useI18n()
const m = (s: any, id: number) => s.mastery?.[id]
</script>
<style scoped>
.cell { transition: transform .15s ease, box-shadow .15s ease; }
.cell:hover { transform: scale(1.06); box-shadow: 0 4px 12px rgba(23, 43, 77, .15); }
</style>
