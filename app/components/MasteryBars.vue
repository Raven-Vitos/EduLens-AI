<template>
  <ul  :class="compact ? 'space-y-1' : 'space-y-2.5'">
    <li v-for="tp in topics" :key="tp.id">
      <div class="flex items-baseline justify-between text-sm gap-2">
        <span class="font-medium">{{ display(tp.name) }}</span>
        <span class="text-xs text-muted whitespace-nowrap"><b class="text-ink text-sm">{{ mastery[tp.id] ? mastery[tp.id].pct + '%' : '—' }}</b> · n={{ mastery[tp.id]?.n ?? 0 }} · {{ t('level.' + (mastery[tp.id]?.level ?? 'nodata')) }}</span>
      </div>
      <div class="relative h-2 rounded-full overflow-hidden mt-1" :class="mastery[tp.id] ? 'bg-gray-soft' : 'lv-nodata'"  :role="mastery[tp.id]?.pct != null ? 'meter' : undefined" :aria-valuenow="mastery[tp.id]?.pct ?? undefined" aria-valuemin="0" aria-valuemax="100" :aria-label="display(tp.name)">
        <div v-if="mastery[tp.id]" class="h-full rounded-full bar" :style="{ width: mastery[tp.id].pct + '%', background: color(mastery[tp.id].level) }"></div>
        <span class="absolute top-0 bottom-0 w-px bg-ink/30" style="left: 60%"></span><span class="absolute top-0 bottom-0 w-px bg-ink/30" style="left: 80%"></span>
      </div>
      
    </li>
  </ul>
</template>
<script setup lang="ts">
defineProps<{ topics: { id: number; name: string }[]; mastery: Record<number, any>; compact?: boolean }>()
const { t, display } = useI18n()
const color = (l: string) => ({ repeat: '#E4664F', consolidate: '#E0A021', confident: '#2E8B57' } as any)[l] ?? '#A5ADBA'
</script>
<style scoped>
@media (prefers-reduced-motion: reduce) { .bar { animation: none !important; } }
.bar { animation: grow .7s ease both; transform-origin: left; }
@keyframes grow { from { transform: scaleX(0) } to { transform: scaleX(1) } }
</style>
