/** Детерминированный AI-помощник (режим без ключей): отвечает на типовые вопросы по рассчитанным показателям. */
export interface ClassPayload {
  class: string; subject: string; average: { pct: number | null; n: number }; students: number
  topics: { topic?: string; mastery_pct: number | null; observations: number; students_with_data: number; share_need_repeat_pct: number | null }[]
  trends: { topic?: string; first: number; last: number; delta: number; points: number; trend: string }[]
  recurring_errors: { category: string; count: number }[]
  students_needing_support: { code: string; reasons: string[]; declineObservations?: number; average: number | null; observations: number }[]
}

const REASON_RU: Record<string, string> = { repeat_topics: 'темы ниже 60%', decline: 'устойчивое снижение (≥3 наблюдения)', recurring_errors: 'повторяющиеся ошибки' }

export const intents = ['decline', 'difficult_topics', 'support', 'improving', 'sessions', 'summary'] as const
export type Intent = typeof intents[number]

const safeQuestionWords = new Set((
  'на что обратить внимание в классе с чего начать как лучше помочь приоритет урока основные результаты средний балл ' +
  'что видно по данным разберите сравните оцените ситуацию динамика выводы тенденция разбор список группы первые шаги ' +
  'сыныпта сынып бойынша неге назар аударған жөн неден бастау керек қалай орташа балл нәтиже жалпы деректерді талдаңыз ' +
  'қорытынды үрдіс топ оқу қадамдар'
).split(' '))

/** Send only generic educational terms, never user-entered names, codes or arbitrary text. */
export function anonymizedQuestionPayload(question: string, lang: 'ru' | 'kk') {
  const words = question.toLowerCase().match(/\p{L}+/gu) ?? []
  return { lang, terms: words.filter(word => safeQuestionWords.has(word)).slice(0, 24) }
}

export function classifyQuestion(question: string): Intent {
  const q = question.toLowerCase()
  if (/сниж|ухудш|падени|төмен/.test(q)) return 'decline'
  if (/затрудн|трудн|сложн|слаб|проблем|қиын/.test(q)) return 'difficult_topics'
  if (/поддерж|помощ|помоч|кому|көмек|қолдау/.test(q)) return 'support'
  if (/улучш|рост|прогресс|растут|жақсар|өсу/.test(q)) return 'improving'
  if (/занят|урок|провести|сабақ|консультац/.test(q)) return 'sessions'
  return 'summary'
}

export function ruleBasedAnswer(q: string, p: ClassPayload, lang?: string, selected?: Intent): { answer: string; intent: Intent } {
  const intent = selected ?? classifyQuestion(q)
  if (lang === 'kk') return { intent, answer: answerKk(intent, p) }
  const known = p.topics.filter(t => t.mastery_pct !== null)
  const hard = [...known].sort((a, b) => a.mastery_pct! - b.mastery_pct!)
  const head = `${p.class}, ${p.subject}.`
  if (intent === 'difficult_topics') {
    const top = hard.filter(t => (t.share_need_repeat_pct ?? 0) >= 30).map(t => `• «${t.topic}» — ${t.mastery_pct}% (наблюдений: ${t.observations}); повторение нужно ${t.share_need_repeat_pct ?? 0}% обучающихся (из ${t.students_with_data} с данными)`)
    return { intent: 'difficult_topics', answer: `${head} Наибольшие затруднения:\n${top.length ? top.join('\n') : 'Тем с долей повторения от 30% не выявлено.'}\n\nНаблюдение основано на рассчитанных показателях. Причины — гипотезы, их стоит проверить на занятии.` }
  }
  if (intent === 'support') {
    const list = p.students_needing_support.map(x => `• ${x.code}: ${x.reasons.map(r => REASON_RU[r] ?? r).join(', ')} (средний ${x.average ?? '—'}%, наблюдений: ${x.observations})`)
    return { intent: 'support', answer: list.length ? `${head} Дополнительная поддержка может потребоваться (${list.length}):\n${list.join('\n')}\n\nЭто сигнал для внимания преподавателя, а не оценка.` : `${head} По текущим данным сигналов нет.` }
  }
  if (intent === 'improving') {
    const up = p.trends.filter(t => t.trend === 'up')
    return { intent: 'improving', answer: up.length ? `${head} Улучшение (≥ +10 п.п., не менее 3 дат):\n${up.map(t => `• «${t.topic}»: ${t.first}% → ${t.last}% (+${t.delta} п.п., точек: ${t.points})`).join('\n')}` : `${head} Устойчивого улучшения (≥ +10 п.п. за ≥3 даты) не выявлено.` }
  }
  if (intent === 'decline') {
    const d = p.students_needing_support.filter(x => x.reasons.includes('decline'))
    const down = p.trends.filter(t => t.trend === 'down')
    return { intent: 'decline', answer: `${head} Устойчивое снижение (правило: ≥3 последовательных убывающих результата, падение ≥10 п.п.): ${d.length ? d.map(x => `${x.code} (n=${x.declineObservations ?? x.observations})`).join(', ') : 'не выявлено'}.${down.length ? `\nТемы со снижением: ${down.map(t => `«${t.topic}» ${t.first}% → ${t.last}%`).join(', ')}.` : ''}` }
  }
  if (intent === 'sessions') {
    const need = known.filter(t => (t.share_need_repeat_pct ?? 0) >= 30).sort((a, b) => (b.share_need_repeat_pct ?? 0) - (a.share_need_repeat_pct ?? 0))
    const err = p.recurring_errors[0]
    return { intent: 'sessions', answer: `${head} Предлагаемые дополнительные занятия:\n${need.length ? need.map((t, i) => `${i + 1}. «${t.topic}» — для группы ${t.share_need_repeat_pct}% обучающихся (освоение ${t.mastery_pct}%, наблюдений: ${t.observations})`).join('\n') : '• Групповых занятий не требуется: ни одна тема не требует повторения у ≥30% класса.'}${err ? `\nВключить разбор типовой ошибки «${err.category}» (${err.count} случаев).` : ''}\n\nРешение о проведении занятий принимает преподаватель.` }
  }
  return {
    intent: 'summary',
    answer: `${head} Средний результат: ${p.average.pct ?? '—'}% (наблюдений: ${p.average.n}). Самая сложная тема: ${hard[0] ? `«${hard[0].topic}» (${hard[0].mastery_pct}%)` : '—'}.\nЯ могу ответить: какие темы вызвали затруднения, кому нужна поддержка, где есть улучшение или снижение, какие занятия провести.`
  }
}

function answerKk(intent: Intent, p: ClassPayload): string {
  const head = `${p.class}, ${p.subject}.\n`
  const topicLine = (t: ClassPayload['topics'][number]) =>
    `• «${t.topic}» — ${t.mastery_pct ?? '—'}% (n=${t.observations}); қайта оқу қажет: ${t.share_need_repeat_pct}%, дерегі бар оқушы саны: ${t.students_with_data}.`
  if (intent === 'difficult_topics' || intent === 'sessions') {
    const topics = p.topics.filter(t => (t.share_need_repeat_pct ?? 0) >= 30)
    const title = intent === 'sessions' ? 'Қосымша сабаққа ұсынылатын тақырыптар' : 'Қиындық туғызған тақырыптар'
    return head + title + '\n' + (topics.length ? topics.map(topicLine).join('\n') : 'Қайта оқуды қажет ететін оқушылардың үлесі 30%-ға жеткен тақырып анықталмады.')
  }
  if (intent === 'support') {
    const reasons: Record<string, string> = { repeat_topics: 'қайта оқуды қажет ететін тақырыптар', decline: 'тұрақты төмендеу', recurring_errors: 'қайталанатын қателер' }
    const rows = p.students_needing_support.map(s => `• ${s.code}: ${s.reasons.map(r => reasons[r]).filter(Boolean).join(', ')} (орташа нәтиже ${s.average ?? '—'}%, n=${s.observations})`)
    return head + (rows.length ? 'Қосымша қолдау қажет болуы мүмкін\n' + rows.join('\n') : 'Қосымша қолдау қажеттігі анықталмады.')
  }
  if (intent === 'decline') {
    const rows = p.students_needing_support.filter(s => s.reasons.includes('decline'))
    return head + 'Тұрақты төмендеу (қатарынан кемінде үш төмен нәтиже және кемінде 10 пайыздық тармақ): ' +
      (rows.length ? rows.map(s => `${s.code} (n=${s.declineObservations ?? s.observations})`).join(', ') : 'анықталмады.')
  }
  if (intent === 'improving') {
    const rows = p.trends.filter(t => t.trend === 'up')
    return head + (rows.length ? 'Жақсарған тақырыптар\n' + rows.map(t => `• «${t.topic}»: ${t.first}% → ${t.last}% (n=${t.points})`).join('\n') : 'Тұрақты жақсару анықталмады.')
  }
  return head + `Орташа нәтиже: ${p.average.pct ?? '—'}% (n=${p.average.n}). Қолдау, қиын тақырыптар және нәтиже динамикасы туралы сұрай аласыз.`
}
