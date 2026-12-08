<template>
  <div class="space-y-14">
    <section class="grid lg:grid-cols-[1.1fr_1fr] gap-10 items-center pt-4 fade-in">
      <div>
        <p class="chip bg-teal/10 text-teal mb-4">EduLens AI · {{ t('brand.slogan') }}</p>
        <h1 class="text-4xl md:text-5xl font-bold tracking-tight leading-[1.1]">{{ t('home.hero') }}</h1>
        <p class="text-lg text-muted mt-5 max-w-xl">{{ t('home.lead') }}</p>
        <div class="flex flex-wrap gap-3 mt-7">
          <NuxtLink to="/demo" class="btn-primary !min-h-12 !px-5 text-base"><PlayCircle :size="18" aria-hidden="true" />{{ t('home.ctaDemo') }}</NuxtLink>
          <NuxtLink :to="user ? home(user.role) : '/login'" class="btn-ghost !min-h-12 !px-5 text-base">{{ t('home.ctaLogin') }}<ArrowRight :size="18" aria-hidden="true" /></NuxtLink>
        </div>
        <p class="mt-6 text-sm font-semibold text-ink/80 border-l-4 border-teal pl-3">{{ t('brand.principle') }}</p>
      </div>
      <div class="card p-5" aria-hidden="true">
        <p class="label">{{ t('home.problem') }}</p>
        <div class="grid grid-cols-2 gap-3">
          <div v-for="s in sample" :key="s.n" class="rounded-xl border border-line p-3">
            <p class="text-xs text-muted">{{ t('demo.student') }} {{ s.n }}</p>
            <p class="text-3xl font-bold">75%</p>
            <div class="mt-2 space-y-1">
              <div v-for="(v, i) in s.v" :key="i" class="flex items-center gap-2 text-xs">
                <span class="w-20 truncate text-muted">{{ topicsShort[i] }}</span>
                <span class="flex-1 h-2 rounded bg-gray-soft overflow-hidden"><span class="block h-full rounded" :style="{ width: v + '%', background: v < 60 ? '#E4664F' : v < 80 ? '#E0A021' : '#2E8B57' }"></span></span>
                <b class="w-8 text-right">{{ v }}</b>
              </div>
            </div>
          </div>
        </div>
        <p class="text-sm mt-4">{{ t('home.problemText') }}</p>
      </div>
    </section>

    <section aria-labelledby="how">
      <h2 id="how" class="text-2xl font-bold mb-5">{{ t('home.how') }}</h2>
      <ol class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <li v-for="(s, i) in steps" :key="i" class="card p-5">
          <component :is="s.icon" :size="22" class="text-brand" aria-hidden="true" />
          <p class="text-xs font-bold text-teal mt-3">0{{ i + 1 }}</p>
          <p class="font-semibold mt-1">{{ t(s.k) }}</p>
        </li>
      </ol>
    </section>

    <section aria-labelledby="trust" class="card p-6 md:p-8 bg-gradient-to-br from-white to-brand/5">
      <h2 id="trust" class="text-2xl font-bold mb-4">{{ t('home.trust') }}</h2>
      <ul class="grid md:grid-cols-2 gap-3">
        <li v-for="k in ['home.trust1','home.trust2','home.trust3','home.trust4']" :key="k" class="flex gap-3 items-start"><ShieldCheck :size="20" class="text-teal shrink-0 mt-0.5" aria-hidden="true" /><span>{{ t(k) }}</span></li>
      </ul>
      <div class="mt-6"><LevelLegend /></div>
      <p class="text-xs text-muted mt-2">{{ t('common.thresholdsNote') }}</p>
    </section>
  </div>
</template>
<script setup lang="ts">
import { PlayCircle, ArrowRight, ShieldCheck, Upload, Calculator, Sparkles, UserCheck } from 'lucide-vue-next'
const { t } = useI18n()
const { user, home } = useAuth()
const topicsShort = ['Обыкн. дроби', 'Десят. дроби', 'Проценты', 'Уравнения']
const sample = [{ n: 'А', v: [90, 85, 35, 90] }, { n: 'Б', v: [45, 80, 95, 80] }]
const steps = [{ icon: Upload, k: 'home.step1' }, { icon: Calculator, k: 'home.step2' }, { icon: Sparkles, k: 'home.step3' }, { icon: UserCheck, k: 'home.step4' }]
</script>
