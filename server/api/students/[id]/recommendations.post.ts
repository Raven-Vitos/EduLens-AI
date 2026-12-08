import { DEFAULT_THRESHOLDS } from '../../../../shared/analytics'
import { displayName } from '../../../../shared/displayNames'
import { structuredExercises, validateAiRecommendation } from '../../../../shared/aiRecommendation'
export default defineEventHandler(async (event) => {
  const u = requireUser(event, ['admin', 'teacher'])
  const id = intParam(getRouterParam(event, 'id'))
  assertEditStudent(u, id)
  const body = await readBody<{ subjectId?: number; mode?: 'template' | 'ai'; lang?: string }>(event)
  const subjectId = intParam(body?.subjectId, 'subjectId')
  assertSubjectFor(subjectId, { studentId: id })
  const db = useDb()
  const template = templateRecommendationFor(db, id, subjectId, body?.lang)
  if (!template) throw createError({ statusCode: 404, statusMessage: 'Нет данных' })
  let source = 'template'
  let content: any = template
  let note: string | null = null
  if (body?.mode === 'ai' && aiStatus().enabled) {
    const payload = anonymizedStudentPayload(db, id, subjectId)!
    const candidates = payload.topics.filter(t => t.level === 'repeat' || t.level === 'consolidate').sort((a, b) => a.mastery_pct! - b.mastery_pct!)
    try {
      const r = await callLlm(GUARDRAILS + `\nТы — AI-методист. ${answerLanguage(body.lang)} Верни ТОЛЬКО JSON без пояснений.`,
        `Обезличенные рассчитанные показатели обучающегося:\n${JSON.stringify(localizeStudentPayload({ ...payload, topics: candidates, improving_topics: [] }, body.lang))}\n\nСформируй JSON строго такой структуры:
{"summary":string,"items":[{"topicId":number,"focus":string,"exercises":[{"level":"basic"|"medium","action":string,"count":number,"example":string,"outcome":string}]}],"plan":[{"session":number,"title":string,"activities":string[]}],"teacherAdvice":string[]}
items — для одной или двух тем с наименьшим освоением из списка topics. Копируй числовой topicId. При пустом списке верни пустой items и plan. Основания, наблюдения и гипотезы добавит сервер, не включай их в JSON. В summary сформулируй учебную цель без оценок и фактических чисел. Названия тем бери из предоставленного поля topic; не копируй машинные значения уровней в текст.
Для каждой темы предложи два упражнения: конкретное действие, число заданий, пример или исходные данные, ожидаемый результат.
План на 3–4 занятия по выявленному пробелу; последнее занятие — проверка прогресса по этому же пробелу. Освоенные темы включай только с педагогическим обоснованием. Укажи, что план утверждает преподаватель. ${answerLanguage(body.lang)}`, 3200)
      const parsed = r ? structuredExercises(extractJson(r.text), body.lang) : null
      const checked = Array.isArray(parsed?.items) && parsed.items.every((item: any) => Number.isInteger(item?.topicId))
        ? validateAiRecommendation(parsed, candidates) : null
      const prose = checked ? [checked.summary, ...checked.items.flatMap(i => [i.focus, ...i.exercises.map(e => e.text)]),
        ...checked.plan.flatMap(p => [p.title, ...p.activities]), ...checked.teacherAdvice] : []
      const localeOk = body.lang !== 'kk' || (
        /[әіңғүұқөһә]/i.test(prose.join(' ')) &&
        !/(?:требуется повторение|уровень освоения|необходимо повторить|по данной теме|данных недостаточно|обыкновенные дроби|десятичные дроби|координатная плоскость|проценты)/i.test(prose.join(' '))
      )
      const usablePlan = checked && (!checked.items.length || (
        checked.plan.length >= 3 && checked.plan.length <= 4 &&
        checked.items.every(i => i.focus.trim() && i.exercises.length >= 2)
      ))
      if (checked && usablePlan && localeOk) {
        const progressCriteria = checked.items.map(item => {
          const topic = displayName(item.topic, body.lang ?? 'ru')
          const threshold = item.basis.level === 'repeat' ? DEFAULT_THRESHOLDS.repeat : DEFAULT_THRESHOLDS.confident
          return body.lang === 'kk'
            ? `«${topic}» тақырыбы бойынша қатарынан екі жұмыста кемінде ${threshold}% жинау.`
            : `«${topic}»: результат от ${threshold}% в двух работах подряд.`
        })
        content = { ...checked, ...studentFacts(payload, body.lang), progressCriteria }
        source = `ai:${r!.provider}:${r!.model}`
      }
      else {
        if (r) aiUnavailable(r.provider)
        note = 'Ответ модели не прошёл проверку оснований — сохранён шаблонный вариант.'
      }
    } catch (e: any) { note = `ИИ недоступен (${e.message}). Сохранён шаблонный вариант.` }
  } else if (body?.mode === 'ai') note = 'API-ключи не настроены — сохранён шаблонный пример без живого ИИ.'
  const recId = saveRecommendation(db, id, subjectId, source, content, u.id)
  return { id: recId, source, note, aiStatus: aiStatus() }
})
