<template>
  <div v-if="pending" class="card p-8 flex items-center gap-3 text-muted" role="status" aria-live="polite">
    <span class="w-5 h-5 border-2 border-brand border-t-transparent rounded-full animate-spin" aria-hidden="true"></span>{{ t('common.loading') }}
  </div>
  <div v-else-if="error" class="card p-6 border-coral/40 bg-coral-soft/40" role="alert">
    <p class="font-semibold">{{ t('common.error') }}</p>
    <p class="text-sm text-muted mt-1">{{ (error as any)?.data?.statusMessage || (error as any)?.statusMessage || (error as any)?.message }}</p>
    <button v-if="retry" class="btn-ghost mt-3" @click="retry">{{ t('common.retry') }}</button>
  </div>
  <slot v-else />
</template>
<script setup lang="ts">
defineProps<{ pending?: boolean; error?: unknown; retry?: () => void }>()
const { t } = useI18n()
</script>
