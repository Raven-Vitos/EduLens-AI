import { describe, it, expect, beforeAll } from 'vitest'
import { openDb, type DB } from '../server/utils/db'
import { studentAnalytics, templateRecommendationFor, accessibleClassIds, canViewStudent, canViewClassDetail, saveRecommendation, listRecommendations, classDashboard, anonymizedClassPayload, anonymizedStudentPayload, type SessionUser } from '../server/utils/repo'
import { ruleBasedAnswer } from '../server/utils/assistant'
import { aiStatus } from '../server/utils/ai'
import { verifyPassword } from '../server/utils/password'

let db: DB
const idOf = (code: string) => (db.prepare('SELECT id FROM students WHERE code = ?').get(code) as any).id
const user = (email: string): SessionUser => db.prepare('SELECT id, email, name, role, institution_id AS institutionId, student_id AS studentId FROM users WHERE email = ?').get(email) as any

beforeAll(() => { db = openDb(':memory:') })

describe('демо-набор', () => {
  it('≥24 обучающихся, 2 класса, 2 предмета, ≥5 тем', () => {
    expect((db.prepare('SELECT COUNT(*) c FROM students').get() as any).c).toBeGreaterThanOrEqual(24)
    expect((db.prepare('SELECT COUNT(*) c FROM classes').get() as any).c).toBe(2)
    for (const s of [1, 2]) expect((db.prepare('SELECT COUNT(*) c FROM topics WHERE subject_id = ?').get(s) as any).c).toBeGreaterThanOrEqual(5)
  })
  it('воспроизводим: одинаковые данные при повторной генерации', () => {
    const db2 = openDb(':memory:')
    const sum = (d: DB) => (d.prepare('SELECT COUNT(*) c, SUM(score) s FROM results').get() as any)
    expect(sum(db2)).toEqual(sum(db))
  })
  it('пароли хранятся в виде хеша', () => {
    const u = db.prepare("SELECT password_hash FROM users WHERE email = 'teacher@edulens.demo'").get() as any
    expect(u.password_hash).toMatch(/^scrypt\$/)
    expect(verifyPassword('Teacher2026!', u.password_hash)).toBe(true)
    expect(verifyPassword('wrong', u.password_hash)).toBe(false)
  })
})

describe('одинаковый средний 75% — разные пробелы', () => {
  it('средние равны, пробелы и рекомендации различаются', () => {
    const a = studentAnalytics(db, idOf('7A-01'), 1)!.subjects[0]!
    const b = studentAnalytics(db, idOf('7A-02'), 1)!.subjects[0]!
    expect(a.average.pct).toBe(75)
    expect(b.average.pct).toBe(75)
    expect(a.gaps[0]!.topic).toBe('Проценты')
    expect(a.gaps[0]!.pct).toBe(35)
    expect(b.gaps[0]!.topic).toBe('Обыкновенные дроби')
    expect(b.gaps[0]!.pct).toBe(45)
    const ra = templateRecommendationFor(db, idOf('7A-01'), 1)!
    const rb = templateRecommendationFor(db, idOf('7A-02'), 1)!
    expect(ra.items[0]!.topic).toBe('Проценты')
    expect(rb.items[0]!.topic).toBe('Обыкновенные дроби')
    expect(ra.items[0]!.basis).toMatchObject({ value: 35, n: 3, level: 'repeat' })
    expect(ra.summary).not.toEqual(rb.summary)
  })
  it('темы без данных остаются «нет данных», а не 0', () => {
    const a = studentAnalytics(db, idOf('7A-01'), 1)!.subjects[0]!
    const prop = a.topics.find(t => t.name === 'Пропорции')!
    expect(a.mastery[prop.id]).toBeUndefined()
  })
  it('повторяющаяся ошибка обнаружена', () => {
    const a = studentAnalytics(db, idOf('7A-01'), 1)!.subjects[0]!
    expect(a.errors.find(e => e.recurring)?.category).toBe('Перевод процента в дробь')
  })
  it('сценарии динамики: снижение у 7A-05', () => {
    const s = studentAnalytics(db, idOf('7A-05'), 1)!.subjects[0]!
    expect(s.decline.declining).toBe(true)
    expect(s.decline.observations).toBeGreaterThanOrEqual(3)
  })
})

describe('разграничение доступа', () => {
  it('преподаватель видит только назначенные классы', () => {
    const t = user('teacher@edulens.demo')
    expect(accessibleClassIds(db, t)).toEqual([1])
    expect(canViewClassDetail(db, t, 1)).toBe(true)
    expect(canViewClassDetail(db, t, 2)).toBe(false)
    expect(canViewStudent(db, t, idOf('7A-03'))).toBe(true)
    expect(canViewStudent(db, t, idOf('7B-03'))).toBe(false)
  })
  it('обучающийся видит только себя', () => {
    const s = user('student@edulens.demo')
    expect(canViewStudent(db, s, idOf('7A-01'))).toBe(true)
    expect(canViewStudent(db, s, idOf('7A-02'))).toBe(false)
    expect(canViewClassDetail(db, s, 1)).toBe(false)
    expect(accessibleClassIds(db, s)).toEqual([])
  })
  it('администрация видит только обобщённое, без поимённых данных', () => {
    const m = user('manager@edulens.demo')
    expect(canViewClassDetail(db, m, 1)).toBe(false)
    expect(canViewStudent(db, m, idOf('7A-01'))).toBe(false)
    expect(accessibleClassIds(db, m)).toEqual([1, 2])
  })
  it('администратор видит всё', () => {
    const a = user('admin@edulens.demo')
    expect(canViewClassDetail(db, a, 2)).toBe(true)
  })
})

describe('сохранение данных', () => {
  it('рекомендация сохраняется черновиком; обучающемуся видны только утверждённые', () => {
    const sid = idOf('7A-01')
    const id = saveRecommendation(db, sid, 1, 'template', templateRecommendationFor(db, sid, 1), 2)
    expect(listRecommendations(db, sid, false).find(r => r.id === id)?.status).toBe('draft')
    expect(listRecommendations(db, sid, true).find(r => r.id === id)).toBeUndefined()
    db.prepare("UPDATE recommendations SET status = 'approved' WHERE id = ?").run(id)
    expect(listRecommendations(db, sid, true).find(r => r.id === id)?.content.items[0].topic).toBe('Проценты')
  })
  it('СУБД отклоняет баллы больше максимума', () => {
    expect(() => db.prepare("INSERT INTO results (student_id, topic_id, date, score, max_score, work_type) VALUES (1, 1, '2026-01-01', 30, 20, 'Тест')").run()).toThrow()
  })
})

describe('работа без API-ключей', () => {
  it('ИИ отключён, помощник отвечает правилами по показателям', () => {
    delete process.env.ANTHROPIC_API_KEY; delete process.env.OPENAI_API_KEY
    expect(aiStatus().enabled).toBe(false)
    const p = anonymizedClassPayload(db, 1, 1)!
    const a = ruleBasedAnswer('Какие темы вызвали наибольшие затруднения?', p)
    expect(a.intent).toBe('difficult_topics')
    expect(a.answer).toMatch(/Проценты|Пропорции/)
    expect(ruleBasedAnswer('Кому требуется дополнительная поддержка?', p).intent).toBe('support')
    expect(ruleBasedAnswer('По каким темам наблюдается улучшение?', p).intent).toBe('improving')
    expect(ruleBasedAnswer('Какие дополнительные занятия стоит провести?', p).intent).toBe('sessions')
  })
  it('в ИИ передаются обезличенные данные', () => {
    const json = JSON.stringify(anonymizedStudentPayload(db, idOf('7A-01'), 1)) + JSON.stringify(anonymizedClassPayload(db, 1, 1))
    const names = (db.prepare('SELECT display_name FROM students').all() as any[]).map(r => r.display_name)
    for (const n of names) expect(json).not.toContain(n)
  })
  it('дашборд класса считается полностью', () => {
    const d = classDashboard(db, 1, 1)!
    expect(d.students.length).toBe(14)
    expect(d.topicStats.length).toBe(6)
    expect(d.dynamics.length).toBeGreaterThan(3)
  })
})

describe('примеры динамики в демо-данных', () => {
  it('есть тема с улучшением на уровне класса', () => {
    const p = anonymizedClassPayload(db, 1, 1)!
    expect(p.trends.find(t => t.topic === 'Уравнения')?.trend).toBe('up')
    expect(ruleBasedAnswer('По каким темам наблюдается улучшение?', p).answer).toContain('Уравнения')
  })
  it('сигнал «нужна поддержка» не охватывает весь класс', () => {
    for (const c of [1, 2]) for (const s of [1, 2]) {
      const d = classDashboard(db, c, s)!
      expect(d.kpi.needSupport).toBeLessThan(d.kpi.students)
    }
  })
})
