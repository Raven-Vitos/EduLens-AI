<template><StudentView :student-id="id" teacher /></template>
<script setup lang="ts">
const id = Number(useRoute().params.id)
</script>
