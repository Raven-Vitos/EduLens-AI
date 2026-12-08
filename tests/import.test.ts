import { describe, it, expect } from 'vitest'
import { validateRows, canonicalizeRows, parseDate, type Lookups } from '../shared/importValidation'
import { validateAiRecommendation } from '../shared/aiRecommendation'

const lk: Lookups = {
  students: new Map([['7A-01', 1]]), subjects: new Map([['математика', 1]]), topics: new Map([['1::проценты', 10]]), today: '2026-12-08'
}
const ok = { student_code: '7a-01', subject: 'Математика', topic: 'Проценты', date: '30.11.2026', score: '14', max_score: '20', work_type: 'Тест', error_category: '', attendance: 'присутствовал' }

describe('валидация импорта', () => {
  it('корректная строка нормализуется', () => {
    const { valid, errors } = validateRows([ok], lk)
    expect(errors).toEqual([])
    expect(valid[0]).toMatchObject({ studentId: 1, topicId: 10, date: '2026-11-30', score: 14, maxScore: 20, attendance: 'present', errorCategory: null })
  })
  it('ошибки по каждому полю, строка не попадает в valid', () => {
    const { valid, errors } = validateRows([{ ...ok, student_code: '9Z-99', date: '31.02.2026', score: '25', max_score: '20', attendance: 'maybe' }], lk)
    expect(valid).toHaveLength(0)
    const codes = errors.map(e => e.code)
    expect(codes).toEqual(expect.arrayContaining(['unknown_student', 'bad_date', 'score_gt_max', 'bad_attendance']))
    expect(errors[0]!.line).toBe(2)
  })
  it('будущая дата, отрицательные и нечисловые баллы, неизвестная тема', () => {
    const { errors } = validateRows([{ ...ok, date: '2027-01-01' }, { ...ok, score: '-1' }, { ...ok, score: 'abc' }, { ...ok, max_score: '0' }, { ...ok, topic: 'Логарифмы' }], lk)
    expect(errors.map(e => e.code)).toEqual(['future_date', 'negative', 'not_number', 'max_positive', 'unknown_topic'])
  })
  it('пустые строки пропускаются, обязательные поля проверяются', () => {
    const { valid, errors } = validateRows([{}, { ...ok, work_type: '' }], lk)
    expect(valid).toHaveLength(0)
    expect(errors).toEqual([{ line: 3, field: 'work_type', code: 'required' }])
  })
  it('русские заголовки и отсутствие колонок', () => {
    const c = canonicalizeRows([{ 'Код обучающегося': '7A-01', 'Предмет': 'Математика', 'Тема': 'Проценты', 'Дата': '2026-11-01', 'Баллы': 5, 'Максимальные баллы': 10, 'Тип работы': 'Тест', 'X': 1 }])
    expect(c.missingColumns).toEqual([])
    expect(c.unknownColumns).toEqual(['X'])
    expect(canonicalizeRows([{ student_code: 'a' }]).missingColumns).toContain('score')
  })
  it('дробные баллы с запятой', () => {
    expect(validateRows([{ ...ok, score: '14,5' }], lk).valid[0]!.score).toBe(14.5)
  })
  it('разбор дат', () => {
    expect(parseDate('2026-02-29')).toBeNull()
    expect(parseDate('1/9/2026')).toBe('2026-09-01')
  })
})

describe('проверка ответа AI-методиста', () => {
  const topics = [{ topic: 'Проценты', mastery_pct: 35, observations: 3, level: 'repeat' }, { topic: 'Пропорции', mastery_pct: null, observations: 0, level: 'nodata' }]
  it('показатели основания берутся из ядра, а не из ответа модели', () => {
    const r = validateAiRecommendation({ summary: 's', items: [{ topic: 'Проценты', basis: { value: 99, n: 50 }, focus: 'f', exercises: [{ level: 'basic', text: 'x' }] }] }, topics)!
    expect(r.items[0]!.basis).toMatchObject({ value: 35, n: 3 })
  })
  it('выдуманная тема или тема без данных — ответ отклоняется', () => {
    expect(validateAiRecommendation({ summary: 's', items: [{ topic: 'Логарифмы' }] }, topics)).toBeNull()
    expect(validateAiRecommendation({ summary: 's', items: [{ topic: 'Пропорции' }] }, topics)).toBeNull()
  })
})
