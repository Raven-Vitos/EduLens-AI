/** Доступ к данным + сборка аналитики. Без зависимостей от HTTP — тестируется напрямую. */
import type { DatabaseSync } from 'node:sqlite'
import {
  averagePct, classTopicStats, dynamics, recurringErrors, studentSummary, supportReasons, topicMastery, topicTrends, sustainedDecline,
  type Metric, type ResultRow
} from '../../shared/analytics'
import { buildTemplateRecommendation } from '../../shared/recommendations'

export type Role = 'admin' | 'teacher' | 'student' | 'manager'
export interface SessionUser { id: number; email: string; name: string; role: Role; institutionId: number | null; studentId: number | null }

type Row = Record<string, any>
const all = (db: DatabaseSync, sql: string, ...p: any[]) => db.prepare(sql).all(...p) as Row[]
const one = (db: DatabaseSync, sql: string, ...p: any[]) => db.prepare(sql).get(...p) as Row | undefined

/* ---------- Разграничение доступа (проверяется на сервере) ---------- */

export function accessibleClassIds(db: DatabaseSync, u: SessionUser): number[] {
  if (u.role === 'admin') return all(db, 'SELECT id FROM classes').map(r => r.id)
  if (u.role === 'teacher') return all(db, 'SELECT c.id FROM teacher_classes tc JOIN classes c ON c.id = tc.class_id WHERE tc.teacher_id = ? AND c.institution_id = ?', u.id, u.institutionId).map(r => r.id)
  if (u.role === 'manager') return all(db, 'SELECT id FROM classes WHERE institution_id = ?', u.institutionId).map(r => r.id)
  return []
}

/** Детальная (поимённая) аналитика класса: администратор и назначенный преподаватель. */
export function canViewClassDetail(db: DatabaseSync, u: SessionUser, classId: number): boolean {
  if (u.role === 'admin') return !!one(db, 'SELECT 1 FROM classes WHERE id = ?', classId)
  if (u.role === 'teacher') return accessibleClassIds(db, u).includes(classId)
  return false
}

export function canViewStudent(db: DatabaseSync, u: SessionUser, studentId: number): boolean {
  if (u.role === 'student') return u.studentId === studentId
  const s = one(db, 'SELECT class_id FROM students WHERE id = ?', studentId)
  if (!s) return false
  return canViewClassDetail(db, u, s.class_id)
}

export function canEditStudent(db: DatabaseSync, u: SessionUser, studentId: number): boolean {
  return (u.role === 'teacher' || u.role === 'admin') && canViewStudent(db, u, studentId)
}

/* ---------- Справочники ---------- */

export function getMeta(db: DatabaseSync, u: SessionUser) {
  const classIds = u.role === 'student'
    ? all(db, 'SELECT class_id AS id FROM students WHERE id = ?', u.studentId).map(r => r.id)
    : accessibleClassIds(db, u)
  const classes = classIds.length ? all(db, `SELECT id, name, grade, institution_id AS institutionId FROM classes WHERE id IN (${classIds.join(',')}) ORDER BY name`) : []
  const institutions = [...new Set(classes.map(c => c.institutionId))]
  const subjectFilter = u.role === 'admin' ? '' : institutions.length ? `WHERE institution_id IN (${institutions.join(',')})` : 'WHERE 0'
  const subjects = all(db, `SELECT id, name, institution_id AS institutionId FROM subjects ${subjectFilter} ORDER BY id`)
  const topics = subjects.length ? all(db, `SELECT id, subject_id AS subjectId, name, position FROM topics WHERE subject_id IN (${subjects.map(s => s.id).join(',')}) ORDER BY subject_id, position, id`) : []
  return { classes: u.role === 'student' ? [] : classes, subjects, topics }
}

export function topicsOf(db: DatabaseSync, subjectId: number) {
  return all(db, 'SELECT id, name FROM topics WHERE subject_id = ? ORDER BY position, id', subjectId) as { id: number; name: string }[]
}

export function loadResults(db: DatabaseSync, opts: { studentIds?: number[]; subjectId?: number; topicId?: number; from?: string; to?: string }): ResultRow[] {
  const w = ['c.institution_id = sub.institution_id']; const p: any[] = []
  if (opts.studentIds) { if (!opts.studentIds.length) return []; w.push(`r.student_id IN (${opts.studentIds.map(Number).join(',')})`) }
  if (opts.subjectId) { w.push('t.subject_id = ?'); p.push(opts.subjectId) }
  if (opts.topicId) { w.push('r.topic_id = ?'); p.push(opts.topicId) }
  if (opts.from) { w.push('r.date >= ?'); p.push(opts.from) }
  if (opts.to) { w.push('r.date <= ?'); p.push(opts.to) }
  return all(db, `SELECT r.id, r.student_id AS studentId, r.topic_id AS topicId, t.subject_id AS subjectId, r.date, r.score, r.max_score AS maxScore,
    r.work_type AS workType, r.error_category AS errorCategory, r.attendance FROM results r JOIN topics t ON t.id = r.topic_id
    JOIN subjects sub ON sub.id = t.subject_id JOIN students st ON st.id = r.student_id JOIN classes c ON c.id = st.class_id
    ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY r.date, r.id`, ...p) as ResultRow[]
}

const mapObj = (m: Map<number, Metric>) => Object.fromEntries([...m.entries()].map(([k, v]) => [k, v]))

/* ---------- Аналитика класса ---------- */

export function classDashboard(db: DatabaseSync, classId: number, subjectId: number, from?: string, to?: string) {
  const cls = one(db, 'SELECT id, name, grade, institution_id AS institutionId FROM classes WHERE id = ?', classId)
  const subject = one(db, 'SELECT id, name, institution_id AS institutionId FROM subjects WHERE id = ?', subjectId)
  if (!cls || !subject || cls.institutionId !== subject.institutionId) return null
  const students = all(db, 'SELECT id, code, display_name AS name FROM students WHERE class_id = ? ORDER BY code', classId) as { id: number; code: string; name: string }[]
  const topics = topicsOf(db, subjectId)
  const rows = loadResults(db, { studentIds: students.map(s => s.id), subjectId, from, to })
  const tStats = classTopicStats(rows, students.map(s => s.id), topics.map(t => t.id))
  const studentRows = students.map(s => {
    const rs = rows.filter(r => r.studentId === s.id)
    return {
      ...s,
      average: averagePct(rs),
      mastery: mapObj(topicMastery(rs)),
      support: supportReasons(rs),
      decline: sustainedDecline(rs)
    }
  })
  const errs = recurringErrors(rows)
  const difficultTopics = tStats.filter(t => (t.shareNeedRepeat ?? 0) >= 30).sort((a, b) => b.shareNeedRepeat! - a.shareNeedRepeat!)
  return {
    class: cls, subject, topics, students: studentRows,
    topicStats: tStats, difficultTopics,
    ranking: [...tStats].filter(t => t.pct !== null).sort((a, b) => b.pct! - a.pct!),
    dynamics: dynamics(rows, 'week'),
    trends: topicTrends(rows),
    errors: errs,
    kpi: {
      average: averagePct(rows),
      observations: rows.length,
      students: students.length,
      needSupport: studentRows.filter(s => s.support.length).length,
      difficultTopics: difficultTopics.length
    }
  }
}

/* ---------- Аналитика обучающегося ---------- */

export function studentAnalytics(db: DatabaseSync, studentId: number, subjectId?: number) {
  const s = one(db, `SELECT s.id, s.code, s.display_name AS name, c.id AS classId, c.name AS className FROM students s JOIN classes c ON c.id = s.class_id WHERE s.id = ?`, studentId)
  if (!s) return null
  const subjects = all(db, 'SELECT id, name FROM subjects WHERE institution_id = (SELECT institution_id FROM classes WHERE id = ?) ORDER BY id', s.classId)
  const bySubject = subjects.filter(sub => !subjectId || sub.id === subjectId).map(sub => {
    const topics = topicsOf(db, sub.id)
    const rows = loadResults(db, { studentIds: [studentId], subjectId: sub.id })
    const sum = studentSummary(rows)
    const names = new Map(topics.map(t => [t.id, t.name]))
    return {
      subject: sub,
      topics,
      average: sum.average,
      mastery: mapObj(sum.mastery),
      gaps: sum.gaps.map(g => ({ ...g, topic: names.get(g.topicId) })),
      decline: sum.decline,
      errors: sum.errors.map(e => ({ ...e, topics: e.topicIds.map(id => names.get(id)) })),
      dynamics: sum.dynamics,
      trends: sum.trends.map(t => ({ ...t, topic: names.get(t.topicId) })),
      support: supportReasons(rows)
    }
  })
  return { student: s, subjects: bySubject }
}

export function templateRecommendationFor(db: DatabaseSync, studentId: number, subjectId: number, lang?: string) {
  const a = studentAnalytics(db, studentId, subjectId)
  const sub = a?.subjects[0]
  if (!a || !sub) return null
  const names = new Map(sub.topics.map(t => [t.id, t.name]))
  return buildTemplateRecommendation({
    subject: sub.subject.name,
    average: sub.average,
    topics: sub.topics.map(t => ({ topicId: t.id, topic: t.name, pct: sub.mastery[t.id]?.pct ?? null, n: sub.mastery[t.id]?.n ?? 0, level: sub.mastery[t.id]?.level ?? 'nodata' })),
    errors: sub.errors.map(e => ({ ...e })),
    topicNames: names,
    decline: sub.decline
  }, lang)
}

/** Обезличенный пакет для ИИ: без имён и кодов — только показатели. */
export function anonymizedStudentPayload(db: DatabaseSync, studentId: number, subjectId: number) {
  const a = studentAnalytics(db, studentId, subjectId)
  const sub = a?.subjects[0]
  if (!sub) return null
  return {
    subject: sub.subject.name,
    thresholds: { repeat: '<60%', consolidate: '60–79%', confident: '≥80%' },
    average: sub.average,
    topics: sub.topics.map(t => ({ topicId: t.id, topic: t.name, mastery_pct: sub.mastery[t.id]?.pct ?? null, observations: sub.mastery[t.id]?.n ?? 0, level: sub.mastery[t.id]?.level ?? 'nodata' })),
    recurring_errors: sub.errors.filter(e => e.recurring).map(e => ({ category: e.category, count: e.count, topics: e.topics })),
    sustained_decline: sub.decline.declining ? { from: sub.decline.from, to: sub.decline.to, observations: sub.decline.observations } : null,
    improving_topics: sub.trends.filter(t => t.trend === 'up').map(t => ({ topic: t.topic, delta: t.delta, points: t.points }))
  }
}

/** Обезличенная сводка класса (коды вместо имён) для AI-помощника. */
export function anonymizedClassPayload(db: DatabaseSync, classId: number, subjectId: number) {
  const d = classDashboard(db, classId, subjectId)
  if (!d) return null
  const names = new Map(d.topics.map(t => [t.id, t.name]))
  return {
    class: d.class.name, subject: d.subject.name,
    average: d.kpi.average, students: d.kpi.students,
    topics: d.topicStats.map(t => ({ topic: names.get(t.topicId), mastery_pct: t.pct, observations: t.n, students_with_data: t.studentsWithData, share_need_repeat_pct: t.shareNeedRepeat })),
    trends: d.trends.map(t => ({ topic: names.get(t.topicId), first: t.first, last: t.last, delta: t.delta, points: t.points, trend: t.trend })),
    recurring_errors: d.errors.filter(e => e.recurring).slice(0, 6).map(e => ({ category: e.category, count: e.count })),
    students_needing_support: d.students.filter(s => s.support.length).map(s => ({ code: s.code, reasons: s.support, declineObservations: s.decline.observations, average: s.average.pct, observations: s.average.n }))
  }
}

/* ---------- Обобщённая аналитика учреждения (без имён) ---------- */

export function institutionOverview(db: DatabaseSync, institutionId: number) {
  const classes = all(db, 'SELECT id, name FROM classes WHERE institution_id = ? ORDER BY name', institutionId)
  const subjects = all(db, 'SELECT id, name FROM subjects WHERE institution_id = ? ORDER BY id', institutionId)
  const cells = classes.flatMap(c => subjects.map(s => {
    const d = classDashboard(db, c.id, s.id)!
    const names = new Map(d.topics.map(t => [t.id, t.name]))
    const hardest = [...d.topicStats].filter(t => t.pct !== null).sort((a, b) => a.pct! - b.pct!)[0]
    return {
      classId: c.id, className: c.name, subjectId: s.id, subjectName: s.name,
      average: d.kpi.average, observations: d.kpi.observations, students: d.kpi.students, needSupport: d.kpi.needSupport,
      hardestTopic: hardest ? { topic: names.get(hardest.topicId), pct: hardest.pct, n: hardest.n, shareNeedRepeat: hardest.shareNeedRepeat } : null,
      topics: d.topicStats.map(t => ({ topic: names.get(t.topicId), pct: t.pct, n: t.n, shareNeedRepeat: t.shareNeedRepeat, level: t.level })),
      dynamics: d.dynamics
    }
  }))
  return { classes, subjects, cells }
}

export function resultDetail(db: DatabaseSync, studentId: number, topicId: number, from?: string, to?: string) {
  return all(db, `SELECT r.id, r.date, r.score, r.max_score AS maxScore, r.work_type AS workType, r.error_category AS errorCategory, r.attendance, t.name AS topic
    FROM results r JOIN topics t ON t.id = r.topic_id
    JOIN subjects sub ON sub.id = t.subject_id JOIN students st ON st.id = r.student_id JOIN classes c ON c.id = st.class_id WHERE c.institution_id = sub.institution_id AND r.student_id = ? AND r.topic_id = ?
    AND r.date >= ? AND r.date <= ? ORDER BY r.date`, studentId, topicId, from ?? '0000-01-01', to ?? '9999-12-31')
}

export function listRecommendations(db: DatabaseSync, studentId: number, onlyApproved: boolean) {
  return all(db, `SELECT r.id, r.subject_id AS subjectId, s.name AS subject, r.source, r.status, r.content, r.created_at AS createdAt, r.updated_at AS updatedAt
    FROM recommendations r JOIN subjects s ON s.id = r.subject_id JOIN students st ON st.id = r.student_id JOIN classes c ON c.id = st.class_id WHERE c.institution_id = s.institution_id AND r.student_id = ? ${onlyApproved ? "AND r.status = 'approved'" : ''} ORDER BY r.id DESC`, studentId)
    .map(r => ({ ...r, content: JSON.parse(r.content) }))
}

export function saveRecommendation(db: DatabaseSync, studentId: number, subjectId: number, source: string, content: unknown, userId: number): number {
  return Number(db.prepare('INSERT INTO recommendations (student_id, subject_id, source, status, content, created_by) VALUES (?, ?, ?, ?, ?, ?)')
    .run(studentId, subjectId, source, 'draft', JSON.stringify(content), userId).lastInsertRowid)
}
