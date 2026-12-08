import { describe, it, expect } from 'vitest'
import { levelOf, averagePct, topicMastery, dynamics, recurringErrors, gaps, sustainedDecline, classTopicStats, topicTrends, type ResultRow } from '../shared/analytics'

const r = (topicId: number, date: string, score: number, maxScore = 100, extra: Partial<ResultRow> = {}): ResultRow => ({ studentId: 1, topicId, date, score, maxScore, ...extra })

describe('пороги освоения', () => {
  it('граничные значения 60 и 80', () => {
    expect(levelOf(59.9)).toBe('repeat')
    expect(levelOf(60)).toBe('consolidate')
    expect(levelOf(79.9)).toBe('consolidate')
    expect(levelOf(80)).toBe('confident')
    expect(levelOf(0)).toBe('repeat')
    expect(levelOf(100)).toBe('confident')
  })
  it('отсутствие данных не равно нулю', () => {
    expect(levelOf(null)).toBe('nodata')
    expect(averagePct([])).toEqual({ pct: null, n: 0, level: 'nodata' })
    expect(topicMastery([r(1, '2026-01-01', 10)]).get(2)).toBeUndefined()
  })
  it('пороги настраиваются', () => {
    expect(levelOf(65, { repeat: 70, confident: 90 })).toBe('repeat')
  })
})

describe('расчёты', () => {
  it('средний результат и число наблюдений', () => {
    expect(averagePct([r(1, '2026-01-01', 50), r(1, '2026-01-02', 15, 20)])).toEqual({ pct: 62.5, n: 2, level: 'consolidate' })
  })
  it('освоение темы взвешивается по баллам', () => {
    const m = topicMastery([r(1, '2026-01-01', 5, 10), r(1, '2026-01-02', 18, 20), r(2, '2026-01-01', 9, 10)])
    expect(m.get(1)).toEqual({ pct: 76.7, n: 2, level: 'consolidate' })
    expect(m.get(2)?.pct).toBe(90)
  })
  it('некорректный максимум игнорируется', () => {
    expect(averagePct([r(1, '2026-01-01', 5, 0)]).n).toBe(0)
  })
  it('динамика по датам упорядочена', () => {
    const d = dynamics([r(1, '2026-01-03', 80), r(1, '2026-01-01', 40), r(2, '2026-01-01', 60)])
    expect(d).toEqual([{ date: '2026-01-01', pct: 50, n: 2 }, { date: '2026-01-03', pct: 80, n: 1 }])
  })
  it('динамика по неделям', () => {
    const d = dynamics([r(1, '2026-12-07', 80), r(1, '2026-12-09', 60)], 'week')
    expect(d).toEqual([{ date: '2026-12-07', pct: 70, n: 2 }])
  })
})

describe('повторяющиеся ошибки', () => {
  it('категория ≥2 раз — повторяющаяся', () => {
    const e = recurringErrors([
      r(1, '2026-01-01', 3, 10, { errorCategory: 'Перевод процента в дробь' }),
      r(1, '2026-01-02', 4, 10, { errorCategory: 'Перевод процента в дробь' }),
      r(2, '2026-01-02', 4, 10, { errorCategory: 'Знак' }),
      r(2, '2026-01-03', 4, 10, { errorCategory: '  ' })
    ])
    expect(e[0]).toMatchObject({ category: 'Перевод процента в дробь', count: 2, recurring: true })
    expect(e[1]).toMatchObject({ category: 'Знак', count: 1, recurring: false })
    expect(e).toHaveLength(2)
  })
})

describe('устойчивое снижение', () => {
  it('один или два результата — вывода нет', () => {
    expect(sustainedDecline([r(1, '2026-01-01', 90)]).declining).toBe(false)
    expect(sustainedDecline([r(1, '2026-01-01', 90), r(1, '2026-01-02', 30)]).declining).toBe(false)
  })
  it('три строго убывающих наблюдения и падение ≥10 п.п.', () => {
    const d = sustainedDecline([r(1, '2026-01-01', 85), r(1, '2026-01-02', 72), r(1, '2026-01-03', 60)])
    expect(d).toMatchObject({ declining: true, from: 85, to: 60, drop: 25, observations: 3 })
  })
  it('убывание с малым падением — не снижение', () => {
    expect(sustainedDecline([r(1, '2026-01-01', 80), r(1, '2026-01-02', 78), r(1, '2026-01-03', 75)]).declining).toBe(false)
  })
  it('рост в конце прерывает снижение', () => {
    expect(sustainedDecline([r(1, '2026-01-01', 90), r(1, '2026-01-02', 70), r(1, '2026-01-03', 50), r(1, '2026-01-04', 80)]).declining).toBe(false)
  })
})

describe('пробелы и класс', () => {
  it('пробелы отсортированы от слабых', () => {
    const g = gaps([r(1, '2026-01-01', 35), r(2, '2026-01-01', 70), r(3, '2026-01-01', 95)])
    expect(g.map(x => x.topicId)).toEqual([1, 2])
    expect(g[0]).toMatchObject({ level: 'repeat', lowConfidence: true })
  })
  it('доля нуждающихся в повторении считается от имеющих данные', () => {
    const rows = [
      { ...r(1, '2026-01-01', 40), studentId: 1 }, { ...r(1, '2026-01-01', 90), studentId: 2 },
      { ...r(2, '2026-01-01', 90), studentId: 3 }
    ]
    const s = classTopicStats(rows, [1, 2, 3], [1, 2, 3])
    expect(s[0]).toMatchObject({ topicId: 1, studentsWithData: 2, studentsNeedRepeat: 1, shareNeedRepeat: 50 })
    expect(s[2]).toMatchObject({ topicId: 3, pct: null, shareNeedRepeat: null, level: 'nodata' })
  })
  it('тренд темы требует ≥3 дат', () => {
    expect(topicTrends([r(1, '2026-01-01', 40), r(1, '2026-01-08', 90)])).toHaveLength(0)
    expect(topicTrends([r(1, '2026-01-01', 40), r(1, '2026-01-08', 50), r(1, '2026-01-15', 70)])[0]).toMatchObject({ trend: 'up', delta: 30 })
  })
})
