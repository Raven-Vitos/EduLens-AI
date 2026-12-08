<template>
  <div class="space-y-4">
    <div class="no-print"><button class="btn-primary" @click="print"><Printer :size="16" aria-hidden="true" />{{ t('common.print') }}</button></div>
    <StudentView :student-id="id" />
  </div>
</template>
<script setup lang="ts">
import { Printer } from 'lucide-vue-next'
const { t } = useI18n()
const id = Number(useRoute().params.id)
const print = () => window.print()
</script>
