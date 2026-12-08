import type { Lookups } from '../../shared/importValidation'
import { useDb, type DB } from './db'
import { accessibleClassIds, getMeta, type SessionUser } from './repo'

export function buildLookups(u: SessionUser, db: DB = useDb()): Lookups {
  const classIds = accessibleClassIds(db, u)
  const students = new Map<string, number>()
  const institutionByStudent = new Map<number, number>()
  if (classIds.length) {
    const rows = db.prepare(`SELECT s.id, s.code, c.institution_id AS institutionId FROM students s JOIN classes c ON c.id = s.class_id WHERE c.id IN (${classIds.join(',')})`).all()
    for (const row of rows) {
      students.set(String(row.code).toUpperCase(), Number(row.id))
      institutionByStudent.set(Number(row.id), Number(row.institutionId))
    }
  }
  const meta = getMeta(db, u)
  const subjects = new Map<string, number>()
  const topics = new Map<string, number>()
  function addUnique(index: Map<string, number>, key: string, id: number) {
    index.set(key, index.has(key) ? 0 : id)
  }
  for (const s of meta.subjects) addUnique(subjects, `${s.institutionId}::${String(s.name).trim().toLowerCase()}`, s.id)
  for (const t of meta.topics) addUnique(topics, `${t.subjectId}::${String(t.name).trim().toLowerCase()}`, t.id)
  for (const [key, id] of topics) if (!id) topics.delete(key)
  return {
    students, subjects, topics,
    subjectForStudent: (studentId, name) => subjects.get(`${institutionByStudent.get(studentId)}::${name}`) || undefined
  }
}
