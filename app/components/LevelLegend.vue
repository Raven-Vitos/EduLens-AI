<template>
  <div class="flex flex-wrap gap-2 text-xs" role="list">
    <span v-for="l in levels" :key="l" role="listitem" class="chip" :class="'lv-' + l">
      <span class="w-2.5 h-2.5 rounded-sm" :style="{ background: dot[l] }" aria-hidden="true"></span>{{ t('level.' + l) }} · {{ t('level.short.' + l) }}
    </span>
  </div>
</template>
<script setup lang="ts">
const { t } = useI18n()
const levels = ['repeat', 'consolidate', 'confident', 'nodata'] as const
const dot = { repeat: '#E4664F', consolidate: '#E0A021', confident: '#2E8B57', nodata: '#A5ADBA' }
</script>
