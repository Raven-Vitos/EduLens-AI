import ExcelJS from 'exceljs'
import { IMPORT_COLUMNS } from '../../../shared/importValidation'
const HEAD = [...IMPORT_COLUMNS]
const EX = [['7A-03', 'Математика', 'Проценты', '2026-11-30', 14, 20, 'Тест', 'Перевод процента в дробь', 'present'], ['7A-04', 'Математика', 'Уравнения', '2026-11-30', 18, 20, 'Тест', '', 'present']]
export default defineEventHandler(async (event) => {
  requireUser(event, ['admin', 'teacher'])
  const format = getQuery(event).format === 'xlsx' ? 'xlsx' : 'csv'
  if (format === 'csv') {
    setHeader(event, 'content-type', 'text/csv; charset=utf-8')
    setHeader(event, 'content-disposition', 'attachment; filename="edulens_template.csv"')
    return '﻿' + [HEAD, ...EX].map(r => r.join(',')).join('\r\n')
  }
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('results')
  ws.addRow(HEAD); EX.forEach(r => ws.addRow(r))
  ws.getRow(1).font = { bold: true }
  ws.columns.forEach(c => { c.width = 22 })
  const help = wb.addWorksheet('help')
  ;[['Поле', 'Описание'], ['student_code', 'Код обучающегося (например 7A-03), обязательно'], ['subject', 'Название предмета как в системе'], ['topic', 'Тема предмета как в системе'],
    ['date', 'ГГГГ-ММ-ДД или ДД.ММ.ГГГГ, не в будущем'], ['score', 'Полученные баллы ≥ 0'], ['max_score', 'Максимальные баллы > 0, score ≤ max_score'], ['work_type', 'Тип работы: Тест, Контрольная работа…'],
    ['error_category', 'Необязательно: категория ошибки'], ['attendance', 'Необязательно: present / absent / late'], ['work_id', 'Необязательный внешний идентификатор работы для различения совпадающих строк']].forEach(r => help.addRow(r))
  setHeader(event, 'content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  setHeader(event, 'content-disposition', 'attachment; filename="edulens_template.xlsx"')
  return Buffer.from(await wb.xlsx.writeBuffer())
})
