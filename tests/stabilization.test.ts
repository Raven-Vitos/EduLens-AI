import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import ExcelJS from 'exceljs'
import { aiStatus, callLlm } from '../server/utils/ai'
import { anonymizedQuestionPayload, ruleBasedAnswer } from '../server/utils/assistant'
import { intParam, readPeriod } from '../server/utils/auth'
import { openDb } from '../server/utils/db'
import { importResults } from '../server/utils/importResults'
import { anonymizedClassPayload, anonymizedStudentPayload, canViewClassDetail, classDashboard, getMeta, type SessionUser } from '../server/utils/repo'
import { classWorkbook } from '../server/utils/xlsx'
import { structuredExercises, validateAiRecommendation } from '../shared/aiRecommendation'
import { displayName } from '../shared/displayNames'
import { calendarDate } from '../shared/importValidation'
import { studentFacts } from '../server/utils/studentFacts'

const db = openDb(':memory:')
db.exec(`
  INSERT INTO institutions (id, name) VALUES (2, 'Second institution');
  INSERT INTO classes (id, institution_id, name) VALUES (3, 2, '7A');
  INSERT INTO students (id, class_id, code, display_name) VALUES (100, 3, 'SECOND-01', 'Synthetic');
  INSERT INTO subjects (id, institution_id, name) VALUES (100, 2, 'Математика');
  INSERT INTO topics (id, subject_id, name) VALUES (100, 100, 'Проценты'), (101, 100, 'Только второе учреждение');
  INSERT INTO teacher_classes (teacher_id, class_id) VALUES (2, 3);
`)
const teacher: SessionUser = { id: 2, role: 'teacher', institutionId: 1, studentId: null, email: '', name: '' }
const admin: SessionUser = { ...teacher, id: 1, role: 'admin', institutionId: null }
const row = { student_code: '7A-03', subject: 'Математика', topic: 'Проценты', date: '2026-10-01', score: 14, max_score: 20, work_type: 'Регрессия', attendance: 'present' }
afterAll(() => db.close())
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('import and tenant boundaries', () => {
  it('detects existing and in-file duplicates, counts errors by row and preserves distinct work', () => {
    const invalid = { ...row, score: -1, max_score: 0 }
    const secondWork = { ...row, work_id: 'assignment-2' }
    const batch = [row, { ...row, score: '14,0', attendance: 'Қатысты' }, secondWork, invalid]
    expect(importResults(db, teacher, batch, false)).toMatchObject({ duplicates: 1, invalid: 1, inserted: 0, duplicateLines: [3] })
    expect(importResults(db, teacher, batch, true)).toMatchObject({ duplicates: 1, invalid: 1, inserted: 2, skipped: 1 })
    expect(importResults(db, teacher, batch, true)).toMatchObject({ duplicates: 3, invalid: 1, inserted: 0, skipped: 3 })
    expect(importResults(db, teacher, [{ ...row, date: '2026-10-02' }], true).inserted).toBe(1)
  })

  it('resolves identical subject and topic names in the institution of each student', () => {
    const other = { ...row, student_code: 'SECOND-01' }
    expect(importResults(db, admin, [row, other], false).valid.map(r => r.topicId)).toEqual([100])
    expect(importResults(db, teacher, [other], true)).toMatchObject({ inserted: 0, invalid: 1 })
    expect(importResults(db, teacher, [{ ...row, topic: 'Только второе учреждение' }], true)).toMatchObject({ inserted: 0, invalid: 1 })
    expect(importResults(db, admin, [other], true).valid[0]?.subjectId).toBe(100)
    expect(getMeta(db, teacher).topics.some(t => t.subjectId === 100)).toBe(false)
    expect(getMeta(db, teacher).subjects.some(s => s.id === 100)).toBe(false)
    expect(canViewClassDetail(db, teacher, 3)).toBe(false)
    expect(classDashboard(db, 1, 100)).toBeNull()
  })
})

describe('grounded analytics', () => {
  it('counts precisely the difficult topics returned in the dashboard', () => {
    const dashboard = classDashboard(db, 1, 1)!
    const difficult = dashboard.topicStats.filter(t => t.shareNeedRepeat !== null && t.shareNeedRepeat >= 30)
    expect(dashboard.kpi.difficultTopics).toBe(difficult.length)
    expect(dashboard.difficultTopics.map(t => t.topicId).sort()).toEqual(difficult.map(t => t.topicId).sort())
  })

  it('uses the same dated observations in the Excel export', async () => {
    const { from, to } = readPeriod({ from: '2026-09-14', to: '2026-09-14' })
    const dashboard = classDashboard(db, 1, 1, from, to)!
    expect(dashboard.kpi.observations).toBeGreaterThan(0)
    expect(dashboard.kpi.observations).toBeLessThan(classDashboard(db, 1, 1)!.kpi.observations)
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await classWorkbook(dashboard) as any)
    let observations = 0
    wb.worksheets[0]!.eachRow((r, i) => { if (i > 4) observations += Number(r.getCell(4).value) })
    expect(observations).toBe(dashboard.kpi.observations)
    expect(() => readPeriod({ from: '2026-09-31' })).toThrow()
  })

  it('decline and support use independent analytics signals, in both languages', () => {
    const payload = anonymizedClassPayload(db, 1, 1)!
    const expected = payload.students_needing_support.filter(s => s.reasons.includes('decline')).map(s => s.code)
    for (const [question, lang] of [['Кому нужна поддержка из-за снижения?', 'ru'], ['Нәтижесі төмендеген кім?', 'kk']] as const) {
      const answer = ruleBasedAnswer(question, payload, lang)
      expect(answer.intent).toBe('decline')
      expect(answer.answer.match(/7A-\d+/g) ?? []).toEqual(expected)
    }
    const highAverage = payload.students_needing_support.find(s => (s.average ?? 0) >= 60)!
    expect(ruleBasedAnswer('Кому нужна поддержка?', payload).answer).toContain(`средний ${highAverage.average}%`)
  })

  it('keeps model topic identifiers and replaces invented grounds with computed values', () => {
    const topics = anonymizedStudentPayload(db, 2, 1)!.topics
    const target = topics.find(t => t.level === 'repeat')!
    const item = { topicId: target.topicId, topic: displayName(target.topic, 'kk'), basis: { value: 1, n: 99 } }
    expect(validateAiRecommendation({ summary: 'Жоспар', items: [item] }, topics)?.items[0]?.basis).toMatchObject({ value: target.mastery_pct, n: target.observations })
    expect(validateAiRecommendation({ summary: 'Жоспар', items: [{ ...item, topicId: 999 }] }, topics)).toBeNull()
  })

  it('rejects malformed identifiers before lookup', () => {
    for (const id of [undefined, false, true, [], [1], 0, -1, 1.2, '1e2', '9007199254740993']) expect(() => intParam(id)).toThrow()
    expect(intParam('100')).toBe(100)
  })
})

it('reports AI connectivity only after real provider outcomes and retries after failures', async () => {
  vi.stubEnv('ANTHROPIC_API_KEY', '')
  vi.stubEnv('OPENAI_API_KEY', '')
  expect(aiStatus().state).toBe('unconfigured')
  vi.stubEnv('OPENAI_API_KEY', 'test-key')
  vi.stubEnv('AI_PROVIDER', 'openai')
  expect(aiStatus().state).toBe('unchecked')
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: 'ok' } }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ finish_reason: 'length', message: { content: 'truncated' } }] }))
  vi.stubGlobal('fetch', fetch)
  await expect(callLlm('system', 'user')).rejects.toThrow('401')
  expect(aiStatus().state).toBe('unavailable')
  await expect(callLlm('system', 'user')).resolves.toMatchObject({ provider: 'openai' })
  expect(aiStatus().state).toBe('working')
  await expect(callLlm('system', 'user')).rejects.toThrow('output limit')
  expect(aiStatus().state).toBe('unavailable')
})

it('omits names, codes and arbitrary input from assistant prompts', () => {
  expect(anonymizedQuestionPayload('На что обратить внимание в классе, Алия 7A-01 alice@example.org?', 'ru')).toEqual({
    lang: 'ru', terms: ['на', 'что', 'обратить', 'внимание', 'в', 'классе']
  })
})

it('renders student facts in Kazakh with original IDs and distinguishes zero observations', () => {
  const payload = anonymizedStudentPayload(db, 1, 1)!
  const percent = payload.topics.find(t => t.topic === 'Проценты')!
  const facts = studentFacts(payload, 'kk', [percent.topicId])
  expect(facts.observations[0]).toMatch(/Басым тақырып.*Пайыздар.*35%.*n=3/)
  expect(facts.observations.join(' ')).toContain('дерек жоқ (n=0)')
  expect(facts.observations.join(' ')).not.toContain('Проценты')
})

it('compares input dates with the local calendar date across midnight', () => {
  expect(calendarDate(new Date('2026-12-07T19:15:00Z'))).toBe('2026-12-08')
})

it('requires action, exercise count, example and learning outcome', () => {
  const exercise = { level: 'basic', action: '5 пайызды бөлшекке айналдыр', count: 5, example: '25% = 1/4.', outcome: 'Пайызды бөлшек түрінде жаза алады.' }
  expect(structuredExercises({ items: [{ topicId: 3, exercises: [exercise] }] }, 'kk')?.items[0]?.exercises[0]?.text)
    .toContain('5 тапсырма')
  expect(structuredExercises({ items: [{ topicId: 3, exercises: [{ ...exercise, outcome: '' }] }] })).toBeNull()
})
