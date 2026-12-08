import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  vite: { plugins: [tailwindcss() as any] },
  app: {
    head: {
      htmlAttrs: { lang: 'ru' },
      title: 'EduLens AI — видеть больше, чем оценки',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'EduLens AI: анализ освоения тем, выявление пробелов и персональные рекомендации. Алгоритмы считают. ИИ интерпретирует. Преподаватель принимает решения.' },
        { name: 'theme-color', content: '#315CBB' }
      ],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }]
    }
  },
  nitro: { experimental: { tasks: false } },
  typescript: { strict: true }
})
