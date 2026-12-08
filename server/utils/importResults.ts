import { validateRows, type RawRow } from '../../shared/importValidation'
import { tx, type DB } from './db'
import { buildLookups } from './lookups'
import type { SessionUser } from './repo'

export function importResults(db: DB, user: SessionUser, rows: RawRow[], commit: boolean) {
  const process = () => {
    const { valid, errors } = validateRows(rows, buildLookups(user, db))
    const find = db.prepare(`SELECT 1 FROM results WHERE student_id = ? AND topic_id = ? AND date = ? AND work_id IS ?
      AND score = ? AND max_score = ? AND work_type = ? AND error_category IS ? AND attendance IS ? LIMIT 1`)
    const insert = commit ? db.prepare(`INSERT INTO results
      (student_id, topic_id, date, work_id, score, max_score, work_type, error_category, attendance, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`) : null
    const seen = new Set<string>()
    const fresh = []
    const duplicateLines: number[] = []
    for (const r of valid) {
      const fields = [r.studentId, r.topicId, r.date, r.workId, r.score, r.maxScore, r.workType, r.errorCategory, r.attendance]
      const key = JSON.stringify(fields)
      if (seen.has(key) || find.get(...fields)) {
        duplicateLines.push(r.line)
        continue
      }
      seen.add(key)
      fresh.push(r)
      insert?.run(...fields, user.id)
    }
    const invalid = new Set(errors.map(e => e.line)).size
    return { valid: fresh, errors, invalid, duplicateLines, duplicates: duplicateLines.length, skipped: rows.length - fresh.length - invalid, inserted: commit ? fresh.length : 0 }
  }
  return commit ? tx(db, process, true) : process()
}
