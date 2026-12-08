import { anonymizedQuestionPayload, intents, type Intent } from '../../utils/assistant'
import { displayName } from '../../../shared/displayNames'

export default defineEventHandler(async (event) => {
  const u = requireUser(event, ['admin', 'teacher'])
  const b = await readBody<{ question?: string; classId?: number; subjectId?: number; lang?: string }>(event)
  const question = String(b?.question ?? '').trim().slice(0, 500)
  if (!question) throw createError({ statusCode: 400, statusMessage: 'Введите вопрос' })
  const classId = intParam(b?.classId, 'classId'); const subjectId = intParam(b?.subjectId, 'subjectId')
  assertClass(u, classId)
  assertSubjectFor(subjectId, { classId })
  const payload = anonymizedClassPayload(useDb(), classId, subjectId)
  if (!payload) throw createError({ statusCode: 404 })
  const lang = b?.lang === 'kk' ? 'kk' : 'ru'
  const localized = {
    ...payload,
    subject: displayName(payload.subject, lang),
    topics: payload.topics.map(t => ({ ...t, topic: displayName(t.topic, lang) })),
    trends: payload.trends.map(t => ({ ...t, topic: displayName(t.topic, lang) }))
  }
  const fallback = ruleBasedAnswer(question, localized, lang)
  if (fallback.intent === 'summary' && aiStatus().enabled) {
    try {
      // Classify the question only. The provider cannot supply figures, names or claims.
      const r = await callLlm(`Classify the educational question. Return JSON {"intent": one of ${intents.join(', ')} }. The input contains only generic educational terms from the question. Use summary if no supported category fits. Preserve enum keys. ${answerLanguage(lang)}`, JSON.stringify(anonymizedQuestionPayload(question, lang)), 500)
      const j = r ? extractJson(r.text) : null
      if (r && intents.includes(j?.intent)) {
        const grounded = ruleBasedAnswer(question, localized, lang, j.intent as Intent)
        return { ...grounded, mode: 'ai', provider: r.provider, model: r.model, basis: localized, aiStatus: aiStatus() }
      }
      if (r) aiUnavailable(r.provider)
    } catch { /* The provider recorded the failure; use the same computed evidence. */ }
  }
  return { ...fallback, mode: 'rules', basis: localized, aiStatus: aiStatus() }
})
