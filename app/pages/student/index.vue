<template>
  <StudentView v-if="user?.studentId" :student-id="user.studentId" />
</template>
<script setup lang="ts">
const { user } = useAuth()
</script>
