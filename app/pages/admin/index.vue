<template>
  <div class="space-y-6">
    <header><h1 class="h1">{{ t('admin.title') }}</h1></header>
    <p v-if="msg" class="text-sm rounded-xl p-3" :class="ok ? 'bg-green-soft' : 'bg-coral-soft'" role="status">{{ msg }}</p>
    <StateBox :pending="pending && !d" :error="error" :retry="refresh">
      <div v-if="d" class="grid lg:grid-cols-2 gap-5">
        <section class="card p-5"><h2 class="h2 mb-3">{{ t('admin.institutions') }}</h2>
          <ul class="text-sm space-y-1 mb-3"><li v-for="i in d.institutions" :key="i.id">{{ i.name }}</li></ul>
          <form class="flex gap-2" @submit.prevent="add('institutions', { name: f.inst }, () => (f.inst = ''))"><label class="sr-only" for="a-inst">{{ t('admin.name') }}</label><input id="a-inst" v-model="f.inst" class="input" :placeholder="t('admin.name')" /><button class="btn-primary">{{ t('admin.add') }}</button></form>
        </section>
        <section class="card p-5"><h2 class="h2 mb-3">{{ t('admin.classes') }}</h2>
          <ul class="text-sm space-y-1 mb-3"><li v-for="c in d.classes" :key="c.id">{{ c.name }} · {{ c.students }} {{ t('common.students').toLowerCase() }}</li></ul>
          <form class="flex gap-2" @submit.prevent="add('classes', { name: f.cls, grade: f.grade }, () => (f.cls = ''))"><input v-model="f.cls" class="input" :placeholder="t('admin.name') + ' (8А)'" :aria-label="t('admin.name')" /><input v-model.number="f.grade" type="number" min="1" max="12" class="input !w-24" :aria-label="t('admin.grade')" /><button class="btn-primary">{{ t('admin.add') }}</button></form>
        </section>
        <section class="card p-5"><h2 class="h2 mb-3">{{ t('admin.teachers') }}</h2>
          <ul class="text-sm space-y-1 mb-3"><li v-for="tc in d.teachers" :key="tc.id">{{ tc.name }} · <span class="text-muted">{{ tc.email }}</span> · {{ tc.classes || '—' }}</li></ul>
          <form class="grid sm:grid-cols-2 gap-2" @submit.prevent="add('teachers', { name: f.tName, email: f.tEmail, password: f.tPw, classIds: f.tClass ? [f.tClass] : [] }, () => { f.tName = ''; f.tEmail = ''; f.tPw = '' })">
            <input v-model="f.tName" class="input" :placeholder="t('admin.fullName')" :aria-label="t('admin.fullName')" /><input v-model="f.tEmail" type="email" class="input" placeholder="e-mail" aria-label="e-mail" />
            <input v-model="f.tPw" type="password" class="input" :placeholder="t('admin.password')" :aria-label="t('admin.password')" autocomplete="new-password" />
            <select v-model.number="f.tClass" class="input" :aria-label="t('common.class')"><option :value="0">—</option><option v-for="c in d.classes" :key="c.id" :value="c.id">{{ c.name }}</option></select>
            <button class="btn-primary sm:col-span-2">{{ t('admin.add') }}</button>
          </form>
          <form class="flex gap-2 mt-3" @submit.prevent="add('assign', { teacherId: f.aT, classId: f.aC })">
            <select v-model.number="f.aT" class="input" :aria-label="t('admin.teachers')"><option v-for="tc in d.teachers" :key="tc.id" :value="tc.id">{{ tc.name }}</option></select>
            <select v-model.number="f.aC" class="input !w-28" :aria-label="t('common.class')"><option v-for="c in d.classes" :key="c.id" :value="c.id">{{ c.name }}</option></select>
            <button class="btn-ghost whitespace-nowrap">{{ t('admin.assign') }}</button>
          </form>
        </section>
        <section class="card p-5"><h2 class="h2 mb-3">{{ t('admin.students') }} ({{ d.students.length }})</h2>
          <ul class="text-sm mb-3 max-h-40 overflow-y-auto columns-2"><li v-for="s in d.students" :key="s.id">{{ s.code }} · {{ s.name }}</li></ul>
          <form class="grid grid-cols-3 gap-2" @submit.prevent="add('students', { code: f.sCode, name: f.sName, classId: f.sClass }, () => { f.sCode = ''; f.sName = '' })">
            <input v-model="f.sCode" class="input" :placeholder="t('admin.code') + ' 7A-15'" :aria-label="t('admin.code')" /><input v-model="f.sName" class="input" :placeholder="t('admin.fullName')" :aria-label="t('admin.fullName')" />
            <select v-model.number="f.sClass" class="input" :aria-label="t('common.class')"><option v-for="c in d.classes" :key="c.id" :value="c.id">{{ c.name }}</option></select>
            <button class="btn-primary col-span-3">{{ t('admin.add') }}</button>
          </form>
        </section>
        <section class="card p-5 lg:col-span-2"><h2 class="h2 mb-3">{{ t('admin.subjects') }}</h2>
          <div class="grid md:grid-cols-2 gap-4 mb-3">
            <div v-for="s in d.subjects" :key="s.id"><p class="font-semibold">{{ s.name }}</p><ol class="text-sm list-decimal pl-5 text-muted"><li v-for="tp in d.topics.filter((x: any) => x.subjectId === s.id)" :key="tp.id">{{ tp.name }}</li></ol></div>
          </div>
          <div class="grid md:grid-cols-2 gap-3">
            <form class="flex gap-2" @submit.prevent="add('subjects', { name: f.subj }, () => (f.subj = ''))"><input v-model="f.subj" class="input" :placeholder="t('common.subject')" :aria-label="t('common.subject')" /><button class="btn-primary">{{ t('admin.add') }}</button></form>
            <form class="flex gap-2" @submit.prevent="add('topics', { name: f.topic, subjectId: f.tSubj }, () => (f.topic = ''))">
              <select v-model.number="f.tSubj" class="input !w-40" :aria-label="t('common.subject')"><option v-for="s in d.subjects" :key="s.id" :value="s.id">{{ s.name }}</option></select>
              <input v-model="f.topic" class="input" :placeholder="t('admin.topic')" :aria-label="t('admin.topic')" /><button class="btn-primary">{{ t('admin.add') }}</button></form>
          </div>
        </section>
      </div>
    </StateBox>
  </div>
</template>
<script setup lang="ts">
const { t } = useI18n()
const { data: d, pending, error, refresh } = await useFetch<any>('/api/admin/data')
const f = reactive({ inst: '', cls: '', grade: 7, tName: '', tEmail: '', tPw: '', tClass: 0, aT: 0, aC: 1, sCode: '', sName: '', sClass: 1, subj: '', topic: '', tSubj: 1 })
const msg = ref(''); const ok = ref(true)
watchEffect(() => { if (!f.aT && d.value?.teachers?.[0]) f.aT = d.value.teachers[0].id })
async function add(entity: string, body: any, reset?: () => void) {
  msg.value = ''
  try { await $fetch(`/api/admin/${entity}`, { method: 'POST', body }); ok.value = true; msg.value = '✓'; reset?.(); await refresh() }
  catch (e: any) { ok.value = false; msg.value = e?.data?.statusMessage || e.message }
}
</script>
