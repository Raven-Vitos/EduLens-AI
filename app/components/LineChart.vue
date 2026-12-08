<template>
  <figure>
    <svg :viewBox="`0 0 ${W} ${H}`" class="w-full h-auto" role="img" :aria-label="label">
      <g v-for="y in [0, 20, 40, 60, 80, 100]" :key="y">
        <line :x1="P" :x2="W - 8" :y1="sy(y)" :y2="sy(y)" :stroke="y === 60 || y === 80 ? '#C9D1DE' : '#EEF1F5'" :stroke-dasharray="y === 60 || y === 80 ? '4 4' : ''" />
        <text :x="P - 6" :y="sy(y) + 4" text-anchor="end" font-size="11" fill="#5E6C84">{{ y }}%</text>
      </g>
      <rect :x="P" :y="sy(60)" :width="W - 8 - P" :height="sy(0) - sy(60)" fill="#E4664F" opacity="0.05" />
      <g v-for="(s, si) in series" :key="si">
        <polyline :points="s.points.map((p) => `${sx(p.date)},${sy(p.pct)}`).join(' ')" fill="none" :stroke="s.color" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" class="draw" />
        <g v-for="(p, i) in s.points" :key="i">
          <circle :cx="sx(p.date)" :cy="sy(p.pct)" r="4" fill="#fff" :stroke="s.color" stroke-width="2"><title>{{ p.date }}: {{ p.pct }}% ({{ p.n }} {{ t('common.n') }})</title></circle>
          <text v-if="s.points.length <= 14 && si === 0" :x="sx(p.date)" :y="labelY(s.points, i)" class="point-label" text-anchor="middle" font-size="10.5" font-weight="600" :fill="s.color">{{ Math.round(p.pct) }}</text>
        </g>
      </g>
      <text v-for="(p, i) in xLabels" :key="'x' + i" :x="sx(p.date)" :y="H - 6" text-anchor="middle" font-size="10.5" fill="#5E6C84">{{ p.label }}</text>
    </svg>
    <figcaption v-if="series.length > 1" class="flex flex-wrap gap-3 text-xs text-muted mt-1">
      <span v-for="s in series" :key="s.name" class="flex items-center gap-1"><span class="w-3 h-1 rounded" :style="{ background: s.color }"></span>{{ s.name }}</span>
    </figcaption>
  </figure>
</template>
<script setup lang="ts">
interface Pt { date: string; pct: number; n: number }
const props = defineProps<{ series: { name: string; color: string; points: Pt[] }[]; label: string }>()
const { t } = useI18n()
const W = 640, H = 220, P = 40
const day = (date: string) => Date.parse(date) / 86400000
const dates = computed(() => [...new Set(props.series.flatMap(s => s.points.map(p => p.date)))].sort())
const sx = (date: string) => {
  const first = dates.value[0], last = dates.value.at(-1)
  if (!first || !last || first === last) return (P + W) / 2
  return P + 16 + ((day(date) - day(first)) / (day(last) - day(first))) * (W - P - 36)
}
const sy = (v: number) => 12 + (100 - v) * ((H - 40) / 100)
function labelY(points: Pt[], index: number) {
  const point = points[index]!
  const neighbors = [points[index - 1], points[index + 1]].filter((p): p is Pt => !!p)
  const y = sy(point.pct)
  const below = y < 21 || (neighbors.length > 0 && neighbors.every(p => p.pct >= point.pct) && y < H - 44)
  return below ? y + 15 : y - 9
}
const xLabels = computed(() => {
  const step = Math.max(1, Math.ceil(dates.value.length / 8))
  return dates.value.filter((_, i) => i % step === 0).map(date => ({ date, label: date.slice(5).split('-').reverse().join('.') }))
})
</script>
<style scoped>
.point-label { paint-order: stroke; stroke: white; stroke-width: 3px; stroke-linejoin: round; }
@media (prefers-reduced-motion: reduce) { .draw { animation: none; stroke-dashoffset: 0; } }
.draw { stroke-dasharray: 2000; stroke-dashoffset: 2000; animation: draw 1s ease forwards; }
@keyframes draw { to { stroke-dashoffset: 0; } }
</style>
