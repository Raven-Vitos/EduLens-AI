import type { anonymizedStudentPayload } from './repo'
import { displayName } from '../../shared/displayNames'

type Payload = NonNullable<ReturnType<typeof anonymizedStudentPayload>>

export function studentFacts(payload: Payload, lang?: string, focus: number[] = []) {
  const kk = lang === 'kk'
  const name = (s?: string) => displayName(s, kk ? 'kk' : 'ru')
  const topics = [...payload.topics].sort((a, b) => Number(focus.includes(b.topicId)) - Number(focus.includes(a.topicId)))
  const observations = topics.map(t => {
    const value = t.mastery_pct === null ? (kk ? 'дерек жоқ' : 'нет данных') : `${t.mastery_pct}%`
    const priority = focus.includes(t.topicId) ? (kk ? 'Басым тақырып · ' : 'Приоритетная тема · ') : ''
    return `${priority}«${name(t.topic)}» — ${value} (n=${t.observations}).`
  })
  if (payload.sustained_decline) {
    const d = payload.sustained_decline
    observations.push(`${kk ? 'Тұрақты төмендеу' : 'Устойчивое снижение'}: ${d.from}% → ${d.to}% (n=${d.observations}).`)
  }
  const hypotheses = payload.recurring_errors.slice(0, 2).map(e => kk
    ? `Қиындық «${name(e.category)}» дағдысымен байланысты болуы мүмкін (n=${e.count}). Мұғалім бұл болжамды тексеруі керек.`
    : `Возможно, затруднение связано с навыком «${name(e.category)}» (n=${e.count}). Предположение требует проверки преподавателем.`)
  if (!hypotheses.length) hypotheses.push(kk ? 'Қиындықтың себебін анықтау үшін дерек жеткіліксіз.' : 'Имеющихся данных недостаточно для установления причины.')
  return { observations, hypotheses }
}

export function localizeStudentPayload(payload: Payload, lang?: string): Payload {
  const name = (s?: string) => displayName(s, lang ?? 'ru')
  return {
    ...payload, subject: name(payload.subject),
    topics: payload.topics.map(t => ({ ...t, topic: name(t.topic) })),
    recurring_errors: payload.recurring_errors.map(e => ({ ...e, category: name(e.category), topics: e.topics.map(name) })),
    improving_topics: payload.improving_topics.map(t => ({ ...t, topic: name(t.topic) }))
  }
}
