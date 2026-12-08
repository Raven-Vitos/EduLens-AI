import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import ExcelJS from 'exceljs'

const [base, dbPath, reportFile] = process.argv.slice(2)
if (!base?.startsWith('http://127.0.0.1:') || !dbPath || !reportFile) {
  throw new Error('Usage: node scripts/check-production.mjs http://127.0.0.1:PORT path-to-isolated-db path-to-report')
}
const output = { checks: [], live: [] }
let cookie = ''
const db = new DatabaseSync(dbPath)
async function request(path, body) {
  const form = body instanceof FormData
  return fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { cookie, ...(body !== undefined && !form ? { 'content-type': 'application/json' } : {}) },
    body: form || body === undefined ? body : JSON.stringify(body)
  })
}
async function json(path, body, expected = 200) {
  const r = await request(path, body)
  assert.equal(r.status, expected, path)
  return r.json()
}
async function check(name, fn) {
  try { await fn(); output.checks.push({ name, passed: true }) }
  catch (e) { output.checks.push({ name, passed: false, error: e.message }); process.exitCode = 1 }
}
const teacher = await request('/api/auth/login', { email: 'teacher@edulens.demo', password: 'Teacher2026!' })
assert.equal(teacher.status, 200)
cookie = teacher.headers.getSetCookie()[0].split(';')[0]

await check('75% vs 75%', async () => {
  const data = await json('/api/demo/pair')
  assert.deepEqual(data.map(p => p.average.pct), [75, 75])
  assert.deepEqual(data.map(p => p.gaps[0].pct), [35, 45])
})
await check('foreign institution and subject HTTP errors', async () => {
  db.exec(`
    INSERT OR IGNORE INTO institutions VALUES (901, 'QA');
    INSERT OR IGNORE INTO classes (id, institution_id, name) VALUES (901, 901, '7А');
    INSERT OR IGNORE INTO subjects VALUES (901, 901, 'Математика');
    INSERT OR IGNORE INTO topics (id, subject_id, name) VALUES (901, 901, 'Проценты');
    INSERT OR IGNORE INTO topics (id, subject_id, name) VALUES (902, 901, 'Чужая тема');
    INSERT OR IGNORE INTO students (id, class_id, code, display_name) VALUES (901, 901, 'QA-901', 'QA');
  `)
  const meta = await json('/api/meta')
  assert(!meta.subjects.some(s => s.id === 901))
  assert(!meta.topics.some(t => [901, 902].includes(t.id)))
  for (const subjectId of [true, [], 0, '1e2']) await json('/api/ai/chat', { question: 'Кому нужна поддержка?', classId: 1, subjectId }, 400)
  for (const [subjectId, status] of [[901, 403], [999999, 404]]) {
    await json('/api/ai/chat', { question: 'Кому нужна поддержка?', classId: 1, subjectId }, status)
    await json('/api/ai/analyze', { studentId: 1, subjectId }, status)
    await json('/api/students/1/recommendations', { subjectId }, status)
  }
  await json('/api/classes/901/dashboard?subjectId=901', undefined, 403)
  await json('/api/students/901/results?topicId=901', undefined, 403)
  const base = { subject: 'Математика', topic: 'Проценты', date: '2026-10-01', score: 14, max_score: 20, work_type: 'QA' }
  const refused = await json('/api/import/commit', { rows: [
    { ...base, student_code: 'QA-901' }, { ...base, student_code: '7A-03', topic: 'Чужая тема' }
  ] })
  assert.deepEqual([refused.inserted, refused.invalid], [0, 2])
})
await check('KPI and export period', async () => {
  const all = await json('/api/classes/1/dashboard?subjectId=1')
  const d = await json('/api/classes/1/dashboard?subjectId=1&from=2026-09-14&to=2026-09-14')
  assert.equal(all.difficultTopics.length, all.kpi.difficultTopics)
  assert(all.difficultTopics.every(t => t.shareNeedRepeat >= 30))
  assert(d.kpi.observations > 0 && d.kpi.observations < all.kpi.observations)
  const report = await request('/report/class?classId=1&subjectId=1&from=2026-09-14&to=2026-09-14')
  assert.equal(report.status, 200)
  assert((await report.text()).includes('n=' + d.kpi.observations))
  const wb = new ExcelJS.Workbook()
  const res = await request('/api/export/class?classId=1&subjectId=1&from=2026-09-14&to=2026-09-14')
  assert.equal(res.status, 200)
  await wb.xlsx.load(Buffer.from(await res.arrayBuffer()))
  let n = 0
  wb.worksheets[0].eachRow((row, idx) => { if (idx > 4) n += Number(row.getCell(4).value) })
  assert.equal(n, d.kpi.observations)
})

for (const format of ['csv', 'xlsx']) await check(`repeat ${format} and concurrent commit`, async () => {
  const header = ['student_code', 'subject', 'topic', 'date', 'score', 'max_score', 'work_type', 'work_id']
  const stamp = 'qa-' + format + '-' + Date.now()
  const row = ['7A-03', 'Математика', 'Проценты', '2026-10-01', 14, 20, 'Тест', stamp]
  const rows = [header, row, row, [...row.slice(0, 4), 30, ...row.slice(5)]]
  let data
  if (format === 'csv') data = rows.map(r => r.join(';')).join('\n')
  else {
    const wb = new ExcelJS.Workbook()
    wb.addWorksheet('results').addRows(rows)
    data = await wb.xlsx.writeBuffer()
  }
  const preview = async () => {
    const fd = new FormData()
    fd.append('file', new Blob([data]), `test.${format}`)
    return json('/api/import/preview', fd)
  }
  const p = await preview()
  assert.deepEqual([p.valid.length, p.duplicates, p.invalid], [1, 1, 1])
  const save = () => json('/api/import/commit', { rows: p.rows })
  const applied = (await Promise.all([save(), save()])).sort((a, b) => b.inserted - a.inserted)
  assert.deepEqual(applied.map(r => [r.inserted, r.skipped, r.invalid]), [[1, 1, 1], [0, 2, 1]])
  const p2 = await preview()
  assert.deepEqual([p2.valid.length, p2.duplicates, p2.invalid], [0, 2, 1])
  assert.equal(db.prepare('SELECT COUNT(*) n FROM results WHERE work_id = ?').get(stamp).n, 1)
})

const before = await json('/api/auth/me')
output.initialAi = before.ai
function aiCheck(name, path, body) {
  return (async () => {
    const start = Date.now()
    try {
      const result = await json(path, body)
      const record = { name, elapsedMs: Date.now() - start, source: result.source ?? result.provider ?? result.mode, note: result.note, status: result.aiStatus?.state }
      if (result.id) {
        const rec = db.prepare('SELECT content, status FROM recommendations WHERE id = ?').get(result.id)
        record.draft = rec.status
        record.verifiedTopics = JSON.parse(rec.content).items.map(i => [i.topic, i.basis.value, i.basis.n])
        record.content = JSON.parse(rec.content)
      } else {
        record.answer = result.answer ?? { observations: result.observations, hypotheses: result.hypotheses }
      }
      return record
    } catch (err) { return { name, error: err.message, elapsedMs: Date.now() - start } }
  })()
}
if (process.env.EDULENS_SKIP_LIVE !== '1') {
  output.live = await Promise.all([
    aiCheck('analyst RU', '/api/ai/analyze', { studentId: 1, subjectId: 1, lang: 'ru' }),
    aiCheck('analyst KK', '/api/ai/analyze', { studentId: 1, subjectId: 1, lang: 'kk' }),
    aiCheck('methodologist 7A-01 RU', '/api/students/1/recommendations', { subjectId: 1, lang: 'ru', mode: 'ai' }),
    aiCheck('methodologist 7A-02 RU', '/api/students/2/recommendations', { subjectId: 1, lang: 'ru', mode: 'ai' }),
    aiCheck('methodologist 7A-01 KK', '/api/students/1/recommendations', { subjectId: 1, lang: 'kk', mode: 'ai' }),
    aiCheck('assistant RU', '/api/ai/chat', { classId: 1, subjectId: 1, lang: 'ru', question: 'На что обратить внимание в классе?' }),
    aiCheck('assistant KK', '/api/ai/chat', { classId: 1, subjectId: 1, lang: 'kk', question: 'Сыныпта неге назар аударған жөн?' })
  ])
}
output.finalAi = (await json('/api/auth/me')).ai
await writeFile(reportFile, JSON.stringify(output, null, 2))
console.log(JSON.stringify({ ...output, live: output.live.map(({ content, answer, ...summary }) => summary) }, null, 2))
db.close()
