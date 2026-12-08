/** AI-аналитик: интерпретирует рассчитанные показатели обучающегося. */
export default defineEventHandler(async (event) => {
  const u = requireUser(event, ['admin', 'teacher'])
  const b = await readBody<{ studentId?: number; subjectId?: number; lang?: string }>(event)
  const studentId = intParam(b?.studentId, 'studentId'); const subjectId = intParam(b?.subjectId, 'subjectId')
  assertStudent(u, studentId)
  assertSubjectFor(subjectId, { studentId })
  const db = useDb()
  const payload = anonymizedStudentPayload(db, studentId, subjectId)
  if (!payload) throw createError({ statusCode: 404 })
  const candidates = payload.topics.filter(t => t.level === 'repeat' || t.level === 'consolidate')
  const localized = localizeStudentPayload(payload, b?.lang)
  if (aiStatus().enabled && candidates.length) {
    try {
      const r = await callLlm(`${GUARDRAILS}\nSelect up to two priority topics for a teacher to review. Use only the supplied candidate topicId integers; prefer repeat over consolidate. Return exactly {"focusTopicIds":[number]}. The server renders localized observations and hypotheses. ${answerLanguage(b?.lang)}`,
        JSON.stringify({ ...localized, topics: localized.topics.filter(t => candidates.some(c => c.topicId === t.topicId)) }), 300)
      const ids: unknown = r ? extractJson(r.text)?.focusTopicIds : null
      const allowed = new Set(candidates.map(t => t.topicId))
      if (r && Array.isArray(ids) && ids.length >= 1 && ids.length <= 2 && new Set(ids).size === ids.length && ids.every(id => allowed.has(id))) {
        return { mode: 'ai', provider: r.provider, ...studentFacts(payload, b?.lang, ids), payload, aiStatus: aiStatus() }
      }
      if (r) aiUnavailable(r.provider)
    } catch { /* Provider status is recorded by the adapter. */ }
  }
  return { mode: 'rules', ...studentFacts(payload, b?.lang, candidates.slice(0, 1).map(t => t.topicId)), payload, aiStatus: aiStatus() }
})
