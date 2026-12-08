import ExcelJS from 'exceljs'
const FILL: Record<string, string> = { repeat: 'FFFDE2DD', consolidate: 'FFFDF0D2', confident: 'FFDDF3E8', nodata: 'FFEDEFF2' }
const LEVEL: Record<string, string> = { repeat: 'Повторение', consolidate: 'Закрепление', confident: 'Уверенно', nodata: 'Нет данных' }

export async function classWorkbook(d: any): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'EduLens AI'
  const ws = wb.addWorksheet('Карта освоения')
  ws.addRow([`EduLens AI — класс ${d.class.name}, ${d.subject.name}`]).font = { bold: true, size: 14 }
  ws.addRow(['Пороги: <60% — повторение; 60–79% — закрепление; ≥80% — уверенное освоение. Аналитические ориентиры, не оценки. n — число наблюдений.'])
  ws.addRow([])
  const head = ws.addRow(['Код', 'Обучающийся', 'Средний %', 'n', ...d.topics.map((t: any) => t.name)])
  head.font = { bold: true }
  for (const s of d.students) {
    const row = ws.addRow([s.code, s.name, s.average.pct ?? '—', s.average.n, ...d.topics.map((t: any) => { const m = s.mastery[t.id]; return m ? `${m.pct}% (n=${m.n})` : 'нет данных' })])
    d.topics.forEach((t: any, i: number) => {
      const lvl = s.mastery[t.id]?.level ?? 'nodata'
      row.getCell(5 + i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILL[lvl] } }
    })
  }
  ws.columns.forEach((c, i) => { c.width = i < 2 ? 18 : 20 })
  const ts = wb.addWorksheet('Темы класса')
  ts.addRow(['Тема', 'Освоение %', 'Наблюдений', 'С данными', 'Нужно повторение', 'Доля, %', 'Уровень']).font = { bold: true }
  const names = new Map(d.topics.map((t: any) => [t.id, t.name]))
  for (const t of d.topicStats) ts.addRow([names.get(t.topicId), t.pct ?? '—', t.n, t.studentsWithData, t.studentsNeedRepeat, t.shareNeedRepeat ?? '—', LEVEL[t.level]])
  ts.columns.forEach(c => { c.width = 20 })
  const dy = wb.addWorksheet('Динамика')
  dy.addRow(['Неделя', 'Средний %', 'Наблюдений']).font = { bold: true }
  for (const p of d.dynamics) dy.addRow([p.date, p.pct, p.n])
  const er = wb.addWorksheet('Ошибки')
  er.addRow(['Категория', 'Количество', 'Повторяющаяся']).font = { bold: true }
  for (const e of d.errors) er.addRow([e.category, e.count, e.recurring ? 'да' : 'нет'])
  return Buffer.from(await wb.xlsx.writeBuffer())
}

export async function studentWorkbook(a: any, recs: any[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  for (const sub of a.subjects) {
    const ws = wb.addWorksheet(sub.subject.name.slice(0, 30))
    ws.addRow([`EduLens AI — ${a.student.code} ${a.student.name}, ${a.student.className}, ${sub.subject.name}`]).font = { bold: true, size: 14 }
    ws.addRow([`Средний результат: ${sub.average.pct ?? '—'}% (наблюдений: ${sub.average.n})`])
    ws.addRow([])
    ws.addRow(['Тема', 'Освоение %', 'Наблюдений', 'Уровень']).font = { bold: true }
    for (const t of sub.topics) {
      const m = sub.mastery[t.id]
      const r = ws.addRow([t.name, m?.pct ?? 'нет данных', m?.n ?? 0, LEVEL[m?.level ?? 'nodata']])
      r.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILL[m?.level ?? 'nodata'] } }
    }
    ws.addRow([])
    ws.addRow(['Повторяющиеся ошибки']).font = { bold: true }
    for (const e of sub.errors.filter((e: any) => e.recurring)) ws.addRow([e.category, e.count])
    ws.addRow([])
    ws.addRow(['Устойчивое снижение', sub.decline.declining ? `${sub.decline.from}% → ${sub.decline.to}%` : 'не выявлено (правило: ≥3 убывающих наблюдения, ≥10 п.п.)'])
    ws.columns.forEach(c => { c.width = 28 })
  }
  if (recs.length) {
    const ws = wb.addWorksheet('Рекомендации')
    ws.addRow(['Предмет', 'Статус', 'Источник', 'Тема', 'Основание', 'Фокус']).font = { bold: true }
    for (const r of recs) for (const it of r.content.items) ws.addRow([r.subject, r.status === 'approved' ? 'Утверждено' : 'Черновик', r.source === 'template' ? 'Шаблон (без живого ИИ)' : r.source, it.topic, `${it.basis.value}%, n=${it.basis.n}`, it.focus])
    ws.columns.forEach(c => { c.width = 26 })
  }
  return Buffer.from(await wb.xlsx.writeBuffer())
}
