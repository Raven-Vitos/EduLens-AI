<template>
  <NuxtLayout><NuxtPage /></NuxtLayout>
</template>
<script setup lang="ts">
const { lang } = useI18n()
useHead({ htmlAttrs: { lang: computed(() => lang.value) } })
</script>
