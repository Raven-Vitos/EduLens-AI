/** Проверка ответа AI-методиста: каждая рекомендация должна ссылаться на реальную тему и точные показатели. */
import type { RecommendationContent } from './recommendations'

const arr = (x: unknown): string[] => (Array.isArray(x) ? x.filter(v => typeof v === 'string').slice(0, 12) : [])

export function validateAiRecommendation(raw: any, topics: { topicId?: number; topic: string; mastery_pct: number | null; observations: number; level: string }[]): RecommendationContent | null {
  if (!raw || typeof raw !== 'object' || typeof raw.summary !== 'string' || !Array.isArray(raw.items)) return null
  const byName = new Map(topics.map(t => [t.topic.toLowerCase(), t]))
  const byId = new Map(topics.map(t => [t.topicId, t]))
  const items = []
  for (const it of raw.items) {
    const t = it?.topicId !== undefined ? byId.get(it.topicId) : byName.get(String(it?.topic ?? '').toLowerCase())
    if (!t || t.mastery_pct === null) return null // ссылка на несуществующую тему или тему без данных
    if (t.level !== 'repeat' && t.level !== 'consolidate') continue
    // Показатели берём из аналитического ядра, а не из ответа модели
    items.push({
      topic: t.topic,
      basis: { metric: 'освоение темы, %', value: t.mastery_pct, n: t.observations, level: t.level as any },
      focus: String(it.focus ?? ''),
      exercises: (Array.isArray(it.exercises) ? it.exercises : []).slice(0, 6).map((e: any) => ({ level: e?.level === 'medium' ? 'medium' as const : 'basic' as const, text: String(e?.text ?? '') })).filter((e: any) => e.text)
    })
  }
  if (!items.length && topics.some(t => t.level === 'repeat' || t.level === 'consolidate')) return null
  return {
    summary: raw.summary,
    observations: arr(raw.observations),
    hypotheses: arr(raw.hypotheses),
    items,
    plan: (Array.isArray(raw.plan) ? raw.plan : []).slice(0, 6).map((p: any, i: number) => ({ session: Number(p?.session) || i + 1, title: String(p?.title ?? ''), activities: arr(p?.activities) })),
    teacherAdvice: arr(raw.teacherAdvice),
    progressCriteria: arr(raw.progressCriteria)
  }
}

export function structuredExercises(raw: any, lang?: string) {
  if (!Array.isArray(raw?.items)) return null
  const items = []
  const seen = new Set<number>()
  for (const item of raw.items) {
    if (!Number.isSafeInteger(item?.topicId) || seen.has(item.topicId) || !Array.isArray(item.exercises)) return null
    seen.add(item.topicId)
    const exercises = []
    for (const e of item.exercises) {
      if (!Number.isSafeInteger(e?.count) || e.count < 1 || e.count > 100 ||
        ![e.action, e.example, e.outcome].every(value => typeof value === 'string' && value.trim())) return null
      const text = lang === 'kk'
        ? `${e.action} (${e.count} тапсырма). Үлгі: ${e.example} Күтілетін нәтиже: ${e.outcome}`
        : `${e.action} (заданий: ${e.count}). Пример: ${e.example} Ожидаемый результат: ${e.outcome}`
      exercises.push({ level: e.level, text })
    }
    items.push({ ...item, exercises })
  }
  return { ...raw, items }
}
