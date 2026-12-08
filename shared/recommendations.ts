/**
 * Детерминированный (шаблонный) генератор рекомендаций.
 * Работает без API-ключей. Результат помечается source = 'template' («пример без живого ИИ»).
 * Каждая рекомендация содержит основание: тема, показатель, количество наблюдений.
 */
import type { Level, RecurringError } from './analytics'
import { displayName } from './displayNames'

export interface TopicInput { topicId: number; topic: string; pct: number | null; n: number; level: Level }

export interface RecItem {
  topic: string
  basis: { metric: string; value: number; n: number; level: Level }
  focus: string
  exercises: { level: 'basic' | 'medium'; text: string }[]
}

export interface RecommendationContent {
  summary: string
  observations: string[]
  hypotheses: string[]
  items: RecItem[]
  plan: { session: number; title: string; activities: string[] }[]
  teacherAdvice: string[]
  progressCriteria: string[]
}

/** Банк упражнений по темам демонстрационной программы (7 класс). */
const BANK: Record<string, { focus: string; basic: string[]; medium: string[] }> = {
  'обыкновенные дроби': {
    focus: 'приведение к общему знаменателю, сравнение и сокращение дробей',
    basic: ['Сократить 10 дробей вида 12/18, 15/25.', 'Привести пары дробей к общему знаменателю (8 заданий).'],
    medium: ['Сложение и вычитание дробей с разными знаменателями (6 примеров).', 'Текстовые задачи на части целого (3 задачи).']
  },
  'десятичные дроби': {
    focus: 'действия с десятичными дробями и округление',
    basic: ['Перевести 10 обыкновенных дробей в десятичные.', 'Округлить числа до десятых и сотых.'],
    medium: ['Умножение и деление десятичных дробей (8 примеров).', 'Задачи на стоимость покупок.']
  },
  'проценты': {
    focus: 'нахождение процента от числа и числа по его проценту, перевод процента в дробь',
    basic: ['Перевести 10 процентов в десятичные дроби (25% = 0,25).', 'Найти 10%, 25%, 50% от заданных чисел.'],
    medium: ['Задачи на скидки и наценки (4 задачи).', 'Найти число по его проценту (4 задачи).']
  },
  'уравнения': {
    focus: 'перенос слагаемых и проверка корня',
    basic: ['Решить 8 уравнений вида ax + b = c с проверкой.', 'Найти ошибку в готовом решении.'],
    medium: ['Уравнения со скобками (6 заданий).', 'Составить уравнение по условию задачи (3 задачи).']
  },
  'пропорции': {
    focus: 'основное свойство пропорции, прямая и обратная пропорциональность',
    basic: ['Найти неизвестный член пропорции (8 заданий).'],
    medium: ['Задачи на прямую и обратную пропорциональность (4 задачи).']
  },
  'координатная плоскость': {
    focus: 'построение точек и чтение координат',
    basic: ['Отметить 10 точек по координатам.'],
    medium: ['Построить фигуру по координатам вершин и найти её площадь.']
  },
  'механическое движение': {
    focus: 'формула скорости, перевод единиц измерения',
    basic: ['Перевести км/ч в м/с (8 заданий).'],
    medium: ['Задачи на движение с графиками (3 задачи).']
  },
  'плотность вещества': {
    focus: 'формула плотности и работа с таблицей плотностей',
    basic: ['Вычислить плотность по массе и объёму (6 заданий).'],
    medium: ['Определить вещество по плотности (3 задачи).']
  },
  'сила и вес': {
    focus: 'различие массы и веса, сила тяжести',
    basic: ['Вычислить силу тяжести для 6 тел.'],
    medium: ['Задачи на равнодействующую сил (3 задачи).']
  },
  'давление': {
    focus: 'формула давления и единицы измерения площади',
    basic: ['Перевести см² в м² (8 заданий).'],
    medium: ['Задачи на давление твёрдых тел (4 задачи).']
  },
  'работа и мощность': {
    focus: 'формулы работы и мощности',
    basic: ['Вычислить работу по силе и пути (6 заданий).'],
    medium: ['Задачи на мощность двигателей (3 задачи).']
  }
}

function bank(topic: string) {
  return BANK[topic.trim().toLowerCase()] ?? {
    focus: 'ключевые понятия темы и типовые задания',
    basic: ['Разобрать 2 решённых примера и выполнить 6 аналогичных заданий базового уровня.'],
    medium: ['Выполнить 3 задания среднего уровня с самопроверкой по образцу.']
  }
}

const LEVEL_RU: Record<Level, string> = {
  repeat: 'требуется повторение', consolidate: 'требуется закрепление', confident: 'уверенное освоение', nodata: 'недостаточно данных'
}

export function buildTemplateRecommendation(input: {
  subject: string
  average: { pct: number | null; n: number }
  topics: TopicInput[]
  errors?: RecurringError[]
  topicNames?: Map<number, string>
  decline?: { declining: boolean; from: number | null; to: number | null; observations: number }
}, lang?: string): RecommendationContent {
  const known = input.topics.filter(t => t.pct !== null)
  const weak = known.filter(t => t.level === 'repeat' || t.level === 'consolidate').sort((a, b) => a.pct! - b.pct!)
  const strong = known.filter(t => t.level === 'confident')
  const noData = input.topics.filter(t => t.pct === null)
  if (lang === 'kk') return templateKk(weak, noData, input.average)
  const items: RecItem[] = weak.slice(0, 3).map(t => {
    const b = bank(t.topic)
    return {
      topic: t.topic,
      basis: { metric: 'освоение темы, %', value: t.pct!, n: t.n, level: t.level },
      focus: b.focus,
      exercises: t.level === 'repeat'
        ? [...b.basic.map(text => ({ level: 'basic' as const, text })), ...b.medium.slice(0, 1).map(text => ({ level: 'medium' as const, text }))]
        : [...b.basic.slice(0, 1).map(text => ({ level: 'basic' as const, text })), ...b.medium.map(text => ({ level: 'medium' as const, text }))]
    }
  })
  const observations: string[] = []
  if (input.average.pct !== null) observations.push(`Средний результат по предмету «${input.subject}» — ${input.average.pct}% (наблюдений: ${input.average.n}).`)
  for (const t of weak) observations.push(`«${t.topic}»: ${t.pct}% — ${LEVEL_RU[t.level]} (наблюдений: ${t.n}${t.n < 2 ? ', низкая достоверность' : ''}).`)
  if (strong.length) observations.push(`Уверенное освоение: ${strong.map(s => `«${s.topic}» ${s.pct}%`).join(', ')}.`)
  if (noData.length) observations.push(`Нет данных (не считается нулём): ${noData.map(s => `«${s.topic}»`).join(', ')}.`)
  const recurring = (input.errors ?? []).filter(e => e.recurring)
  for (const e of recurring) observations.push(`Повторяющаяся категория ошибок «${e.category}» — ${e.count} раз(а).`)
  if (input.decline?.declining) observations.push(`Устойчивое снижение: ${input.decline.from}% → ${input.decline.to}% за последние наблюдения.`)

  const hypotheses: string[] = []
  for (const e of recurring.slice(0, 2)) hypotheses.push(`Гипотеза: затруднение может быть связано с навыком «${e.category}». Требует проверки преподавателем.`)
  if (weak.length && strong.length) hypotheses.push('Возможно, затруднение связано с отдельными навыками этой темы. Предположение требует проверки преподавателем.')

  if (!hypotheses.length) hypotheses.push('Имеющихся данных недостаточно для установления причины.')

  const plan: RecommendationContent['plan'] = []
  if (items.length) {
    plan.push({ session: 1, title: `Диагностика и разбор: «${items[0]!.topic}»`, activities: ['Короткая входная диагностика (5–7 заданий).', `Разбор: ${items[0]!.focus}.`, ...items[0]!.exercises.filter(x => x.level === 'basic').map(x => x.text)] })
    plan.push({ session: 2, title: `Закрепление: «${items[0]!.topic}»`, activities: [...items[0]!.exercises.filter(x => x.level === 'medium').map(x => x.text), 'Самопроверка по образцу.'] })
    if (items[1]) plan.push({ session: 3, title: `Работа с темой «${items[1].topic}»`, activities: [`Разбор: ${items[1].focus}.`, ...items[1].exercises.map(x => x.text)] })
    plan.push({ session: plan.length + 1, title: 'Контрольная проверка прогресса', activities: ['Проверочная работа по темам плана (10–12 заданий).', 'Сравнение с исходными показателями.'] })
  } else {
    plan.push({ session: 1, title: 'Поддержание уровня', activities: ['Задания повышенной сложности по выбору преподавателя.'] })
  }

  const teacherAdvice: string[] = []
  if (items.length) teacherAdvice.push(`Рассмотреть дополнительное занятие по теме «${items[0]!.topic}» (основание: ${items[0]!.basis.value}%, наблюдений: ${items[0]!.basis.n}).`)
  if (recurring.length) teacherAdvice.push(`Включить в разбор типовую ошибку «${recurring[0]!.category}» (встречалась ${recurring[0]!.count} раз).`)
  if (noData.length) teacherAdvice.push(`Собрать данные по темам без результатов: ${noData.map(s => `«${s.topic}»`).join(', ')}.`)
  teacherAdvice.push('Решение о назначении заданий принимает преподаватель; рекомендация не является оценкой.')

  const progressCriteria = items.map(i => `«${i.topic}»: результат ≥ ${i.basis.level === 'repeat' ? 60 : 80}% в двух работах подряд (сейчас ${i.basis.value}%).`)
  if (!progressCriteria.length) progressCriteria.push('Сохранение результата ≥ 80% по всем темам.')

  const summary = items.length
    ? `Приоритет — «${items[0]!.topic}» (${items[0]!.basis.value}%, наблюдений: ${items[0]!.basis.n}).${items[1] ? ` Далее — «${items[1].topic}» (${items[1].basis.value}%).` : ''}`
    : 'Существенных пробелов по доступным данным не выявлено.'

  return { summary, observations, hypotheses, items, plan, teacherAdvice, progressCriteria }
}

function templateKk(weak: TopicInput[], noData: TopicInput[], average: { pct: number | null; n: number }): RecommendationContent {
  const label = (name: string) => displayName(name, 'kk')
  const items: RecItem[] = weak.slice(0, 2).map(t => {
    const exercise = {
      'Проценты': '10 пайыздық мәнді ондық бөлшекке айналдыр. Үлгі: 25% = 0,25. Нәтиже: пайызды бөлшек түрінде жаза алады.',
      'Обыкновенные дроби': '12/18 және 15/25 үлгісіндегі 10 бөлшекті қысқарт. Нәтиже: бөлшекті қысқартылмайтын түрге келтіре алады.'
    }[t.topic] ?? 'Мұғалім ұсынған 2 шешілген мысалды талда және сол үлгі бойынша 6 тапсырма орында. Нәтиже: шешім қадамдарын түсіндіре алады.'
    return {
      topic: t.topic,
      basis: { metric: 'тақырыпты меңгеру, %', value: t.pct!, n: t.n, level: t.level },
      focus: t.topic === 'Проценты' ? 'Пайызды бөлшекке айналдыру және санның пайызын табу'
        : t.topic === 'Обыкновенные дроби' ? 'Бөлшектерді қысқарту және ортақ бөлімге келтіру'
          : `«${label(t.topic)}» тақырыбы бойынша негізгі дағдылар`,
      exercises: [{ level: 'basic', text: exercise }]
    }
  })
  const observations = [`Орташа нәтиже: ${average.pct === null ? 'дерек жоқ' : average.pct + '%'} (n=${average.n}).`]
  for (const topic of weak) observations.push(`«${label(topic.topic)}» — ${topic.pct}% (n=${topic.n}).`)
  for (const topic of noData) observations.push(`«${label(topic.topic)}» — дерек жоқ (n=0).`)
  const first = items[0]
  return {
    summary: first ? `Басым тақырып — «${label(first.topic)}» (${first.basis.value}%, n=${first.basis.n}).` : 'Қолдағы деректерден негізгі оқу олқылығы анықталмады.',
    observations,
    hypotheses: ['Қиындықтың себебін анықтау үшін дерек жеткіліксіз. Болжамды мұғалім тексеруі керек.'],
    items,
    plan: first ? [
      { session: 1, title: 'Бастапқы диагностика', activities: [first.focus, 'Тақырып бойынша 5 қысқа тапсырма орындау.'] },
      { session: 2, title: 'Дағдыны бекіту', activities: first.exercises.map(e => e.text) },
      { session: 3, title: 'Ілгерілеуді тексеру', activities: ['Сол дағды бойынша 5 жаңа тапсырма орындап, бастапқы нәтижемен салыстыру.'] }
    ] : [],
    teacherAdvice: ['Тапсырмалар мен жоспарды мұғалім бекітеді.'],
    progressCriteria: items.map(i => `«${label(i.topic)}» тақырыбы бойынша қатарынан екі жұмыста кемінде ${i.basis.level === 'repeat' ? 60 : 80}% жинау.`)
  }
}
