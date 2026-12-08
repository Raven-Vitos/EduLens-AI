import { DEMO_PAIR } from '../../utils/seed'
import { openDb, type DB } from '../../utils/db'

let syntheticDb: DB | undefined
/** Публичная демонстрация на синтетических данных: только два демо-профиля, без имён. */
export default defineEventHandler((event) => {
  const db = syntheticDb ??= openDb(':memory:')
  const lang = getQuery(event).lang
  const out = []
  for (const [label, code] of [['A', DEMO_PAIR.a], ['B', DEMO_PAIR.b]] as const) {
    const s = db.prepare('SELECT id FROM students WHERE code = ?').get(code) as any
    if (!s) continue
    const a = studentAnalytics(db, s.id, 1)!
    const sub = a.subjects[0]!
    out.push({ label, topics: sub.topics, average: sub.average, mastery: sub.mastery, gaps: sub.gaps, errors: sub.errors.filter((e: any) => e.recurring), recommendation: templateRecommendationFor(db, s.id, 1, lang === 'kk' ? 'kk' : 'ru') })
  }
  return out
})
