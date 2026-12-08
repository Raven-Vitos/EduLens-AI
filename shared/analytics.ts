/**
 * EduLens AI — детерминированное аналитическое ядро.
 * Алгоритмы считают. ИИ интерпретирует. Преподаватель принимает решения.
 *
 * Все функции чистые: на вход — результаты, на выход — показатели с количеством наблюдений (n).
 * Отсутствие данных НЕ равно нулю: такие ячейки получают level = 'nodata' и pct = null.
 */

export interface ResultRow {
  id?: number
  studentId: number
  topicId: number
  subjectId?: number
  date: string // YYYY-MM-DD
  score: number
  maxScore: number
  workType?: string
  errorCategory?: string | null
  attendance?: string | null
}

export type Level = 'repeat' | 'consolidate' | 'confident' | 'nodata'

export interface Thresholds {
  /** ниже — «требуется повторение» */
  repeat: number
  /** ниже — «требуется закрепление», от этого значения — «уверенное освоение» */
  confident: number
}

/** Настраиваемые аналитические ориентиры (не официальные оценки). */
export const DEFAULT_THRESHOLDS: Thresholds = { repeat: 60, confident: 80 }

/** Правило устойчивого снижения: минимум столько последовательных наблюдений, каждое ниже предыдущего. */
export const DECLINE_MIN_OBSERVATIONS = 3
/** …и суммарное падение не меньше этого числа процентных пунктов. */
export const DECLINE_MIN_DROP = 10
/** Повторяющаяся ошибка: одна категория встречается не менее N раз. */
export const RECURRING_ERROR_MIN = 2
/** Сигнал «нужна поддержка» по ошибкам: одна категория ≥ 3 раз (строже, чтобы не создавать шум). */
export const SUPPORT_ERROR_MIN = 3

export const round1 = (x: number) => Math.round(x * 10) / 10

export function resultPct(r: Pick<ResultRow, 'score' | 'maxScore'>): number | null {
  if (!(r.maxScore > 0) || !Number.isFinite(r.score)) return null
  return (r.score / r.maxScore) * 100
}

export function levelOf(pct: number | null | undefined, t: Thresholds = DEFAULT_THRESHOLDS): Level {
  if (pct === null || pct === undefined || Number.isNaN(pct)) return 'nodata'
  if (pct < t.repeat) return 'repeat'
  if (pct < t.confident) return 'consolidate'
  return 'confident'
}

export interface Metric { pct: number | null; n: number; level: Level }

/** Средний результат: среднее процентов по отдельным работам. */
export function averagePct(rows: ResultRow[], t: Thresholds = DEFAULT_THRESHOLDS): Metric {
  const ps = rows.map(resultPct).filter((p): p is number => p !== null)
  if (!ps.length) return { pct: null, n: 0, level: 'nodata' }
  const pct = round1(ps.reduce((a, b) => a + b, 0) / ps.length)
  return { pct, n: ps.length, level: levelOf(pct, t) }
}

/** Уровень освоения темы: сумма баллов / сумма максимумов (взвешенно). */
export function topicMastery(rows: ResultRow[], t: Thresholds = DEFAULT_THRESHOLDS): Map<number, Metric> {
  const acc = new Map<number, { s: number; m: number; n: number }>()
  for (const r of rows) {
    if (!(r.maxScore > 0)) continue
    const a = acc.get(r.topicId) ?? { s: 0, m: 0, n: 0 }
    a.s += r.score; a.m += r.maxScore; a.n += 1
    acc.set(r.topicId, a)
  }
  const out = new Map<number, Metric>()
  for (const [k, a] of acc) {
    const pct = round1((a.s / a.m) * 100)
    out.set(k, { pct, n: a.n, level: levelOf(pct, t) })
  }
  return out
}

export interface DynamicsPoint { date: string; pct: number; n: number }

/** Динамика: средний процент по датам (или по неделям при period='week'). */
export function dynamics(rows: ResultRow[], period: 'day' | 'week' = 'day'): DynamicsPoint[] {
  const acc = new Map<string, number[]>()
  for (const r of rows) {
    const p = resultPct(r)
    if (p === null) continue
    const key = period === 'week' ? weekStart(r.date) : r.date
    const arr = acc.get(key) ?? []
    arr.push(p)
    acc.set(key, arr)
  }
  return [...acc.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, ps]) => ({ date, pct: round1(ps.reduce((a, b) => a + b, 0) / ps.length), n: ps.length }))
}

export function weekStart(date: string): string {
  const d = new Date(date + 'T00:00:00Z')
  const dow = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - dow)
  return d.toISOString().slice(0, 10)
}

export interface RecurringError { category: string; count: number; topicIds: number[]; recurring: boolean }

/** Повторяющиеся ошибки: категории, встречающиеся ≥ RECURRING_ERROR_MIN раз. */
export function recurringErrors(rows: ResultRow[], min = RECURRING_ERROR_MIN): RecurringError[] {
  const acc = new Map<string, { count: number; topics: Set<number> }>()
  for (const r of rows) {
    const c = r.errorCategory?.trim()
    if (!c) continue
    const a = acc.get(c) ?? { count: 0, topics: new Set<number>() }
    a.count++; a.topics.add(r.topicId)
    acc.set(c, a)
  }
  return [...acc.entries()]
    .map(([category, a]) => ({ category, count: a.count, topicIds: [...a.topics], recurring: a.count >= min }))
    .sort((a, b) => b.count - a.count)
}

export interface Gap { topicId: number; pct: number; n: number; level: Level; lowConfidence: boolean }

/** Индивидуальные пробелы: темы ниже порога уверенного освоения, от слабых к сильным. */
export function gaps(rows: ResultRow[], t: Thresholds = DEFAULT_THRESHOLDS): Gap[] {
  const m = topicMastery(rows, t)
  const out: Gap[] = []
  for (const [topicId, v] of m) {
    if (v.pct === null || v.level === 'confident' || v.level === 'nodata') continue
    out.push({ topicId, pct: v.pct, n: v.n, level: v.level, lowConfidence: v.n < 2 })
  }
  return out.sort((a, b) => a.pct - b.pct)
}

export interface DeclineInfo { declining: boolean; observations: number; from: number | null; to: number | null; drop: number; series: number[] }

/**
 * Устойчивое снижение. Правило (документировано в docs/CONCEPT.md):
 * последние DECLINE_MIN_OBSERVATIONS (≥3) результатов в хронологическом порядке
 * строго убывают, и суммарное падение ≥ DECLINE_MIN_DROP п.п.
 * Один или два результата никогда не дают вывода о снижении.
 */
export function sustainedDecline(rows: ResultRow[], minObs = DECLINE_MIN_OBSERVATIONS, minDrop = DECLINE_MIN_DROP): DeclineInfo {
  const series = [...rows]
    .filter(r => resultPct(r) !== null)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.id ?? 0) - (b.id ?? 0))
    .map(r => round1(resultPct(r)!))
  const base: DeclineInfo = { declining: false, observations: series.length, from: null, to: null, drop: 0, series }
  if (series.length < minObs) return base
  // длина хвоста строго убывающей последовательности
  let k = 1
  for (let i = series.length - 1; i > 0; i--) {
    if (series[i]! < series[i - 1]!) k++
    else break
  }
  if (k < minObs) return base
  const from = series[series.length - k]!
  const to = series[series.length - 1]!
  const drop = round1(from - to)
  return { ...base, declining: drop >= minDrop, from, to, drop }
}

export interface TopicTrend { topicId: number; first: number; last: number; delta: number; points: number; trend: 'up' | 'down' | 'flat' }

/** Тренд темы по датам (нужно ≥3 дат). up/down — изменение ≥ 10 п.п. между первой и последней датой. */
export function topicTrends(rows: ResultRow[], minPoints = 3, minDelta = 10): TopicTrend[] {
  const by = new Map<number, ResultRow[]>()
  for (const r of rows) by.set(r.topicId, [...(by.get(r.topicId) ?? []), r])
  const out: TopicTrend[] = []
  for (const [topicId, rs] of by) {
    const d = dynamics(rs)
    if (d.length < minPoints) continue
    const first = d[0]!.pct, last = d[d.length - 1]!.pct
    const delta = round1(last - first)
    out.push({ topicId, first, last, delta, points: d.length, trend: delta >= minDelta ? 'up' : delta <= -minDelta ? 'down' : 'flat' })
  }
  return out.sort((a, b) => b.delta - a.delta)
}

export interface ClassTopicStat {
  topicId: number
  pct: number | null
  n: number
  studentsWithData: number
  studentsNeedRepeat: number
  /** доля обучающихся, нуждающихся в повторении (от имеющих данные), 0..100 */
  shareNeedRepeat: number | null
  level: Level
}

/** Темы, вызывающие затруднения у класса + доля нуждающихся в повторении. */
export function classTopicStats(rows: ResultRow[], studentIds: number[], topicIds: number[], t: Thresholds = DEFAULT_THRESHOLDS): ClassTopicStat[] {
  const perStudent = new Map<number, Map<number, Metric>>()
  for (const sid of studentIds) perStudent.set(sid, topicMastery(rows.filter(r => r.studentId === sid), t))
  const overall = topicMastery(rows, t)
  return topicIds.map(topicId => {
    let withData = 0, need = 0
    for (const sid of studentIds) {
      const m = perStudent.get(sid)?.get(topicId)
      if (!m || m.pct === null) continue
      withData++
      if (m.level === 'repeat') need++
    }
    const o = overall.get(topicId)
    return {
      topicId,
      pct: o?.pct ?? null,
      n: o?.n ?? 0,
      studentsWithData: withData,
      studentsNeedRepeat: need,
      shareNeedRepeat: withData ? round1((need / withData) * 100) : null,
      level: o?.level ?? 'nodata'
    }
  })
}

/** Сводка по обучающемуся. */
export function studentSummary(rows: ResultRow[], t: Thresholds = DEFAULT_THRESHOLDS) {
  return {
    average: averagePct(rows, t),
    mastery: topicMastery(rows, t),
    gaps: gaps(rows, t),
    decline: sustainedDecline(rows),
    errors: recurringErrors(rows),
    dynamics: dynamics(rows),
    trends: topicTrends(rows)
  }
}

/** Нужна ли дополнительная поддержка (нейтральная формулировка, без ярлыков). */
export function supportReasons(rows: ResultRow[], t: Thresholds = DEFAULT_THRESHOLDS): string[] {
  const s = studentSummary(rows, t)
  const reasons: string[] = []
  const repeatTopics = s.gaps.filter(g => g.level === 'repeat' && !g.lowConfidence)
  if (repeatTopics.length) reasons.push('repeat_topics')
  if (s.decline.declining) reasons.push('decline')
  if (s.errors.some(e => e.count >= SUPPORT_ERROR_MIN)) reasons.push('recurring_errors')
  return reasons
}
