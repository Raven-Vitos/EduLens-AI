import Papa from 'papaparse'
import ExcelJS from 'exceljs'
import { canonicalizeRows, type RawRow } from '../../../shared/importValidation'
export default defineEventHandler(async (event) => {
  const u = requireUser(event, ['admin', 'teacher'])
  const form = await readMultipartFormData(event)
  const file = form?.find(f => f.name === 'file')
  if (!file?.data?.length) throw createError({ statusCode: 400, statusMessage: 'Файл не выбран' })
  if (file.data.length > 5 * 1024 * 1024) throw createError({ statusCode: 413, statusMessage: 'Файл больше 5 МБ' })
  const name = (file.filename || '').toLowerCase()
  let raw: RawRow[] = []
  if (name.endsWith('.csv')) {
    const text = file.data.toString('utf8').replace(/^﻿/, '')
    const parsed = Papa.parse<RawRow>(text, { header: true, skipEmptyLines: true, delimitersToGuess: [',', ';', '\t'] })
    raw = parsed.data
  } else if (name.endsWith('.xlsx')) {
    const wb = new ExcelJS.Workbook()
    try { await wb.xlsx.load(file.data as any) } catch { throw createError({ statusCode: 400, statusMessage: 'Не удалось прочитать XLSX' }) }
    const ws = wb.worksheets[0]
    if (!ws) throw createError({ statusCode: 400, statusMessage: 'В книге нет листов' })
    const headers: string[] = []
    ws.getRow(1).eachCell((c, i) => { headers[i] = String(c.text ?? '') })
    ws.eachRow((row, idx) => {
      if (idx === 1) return
      const o: RawRow = {}
      headers.forEach((h, i) => { if (h) { const v = row.getCell(i).value as any; o[h] = v instanceof Date ? v : (v && typeof v === 'object' && 'result' in v ? v.result : row.getCell(i).text) } })
      raw.push(o)
    })
  } else throw createError({ statusCode: 400, statusMessage: 'Поддерживаются только .csv и .xlsx' })
  if (raw.length > 5000) throw createError({ statusCode: 400, statusMessage: 'Не более 5000 строк за один импорт' })
  const canon = canonicalizeRows(raw)
  const result = importResults(useDb(), u, canon.missingColumns.length ? [] : canon.rows, false)
  // нормализуем даты-объекты для повторной отправки
  const rows = canon.rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString().slice(0, 10) : v])))
  return { total: rows.length, rows, ...result, missingColumns: canon.missingColumns, unknownColumns: canon.unknownColumns }
})
