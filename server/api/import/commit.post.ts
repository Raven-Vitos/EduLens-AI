import { canonicalizeRows, type RawRow } from '../../../shared/importValidation'
export default defineEventHandler(async (event) => {
  const u = requireUser(event, ['admin', 'teacher'])
  const body = await readBody<{ rows?: RawRow[] }>(event)
  if (!Array.isArray(body?.rows) || !body.rows.length) throw createError({ statusCode: 400, statusMessage: 'Нет строк для импорта' })
  if (body.rows.length > 5000) throw createError({ statusCode: 400, statusMessage: 'Слишком много строк' })
  const canon = canonicalizeRows(body.rows)
  if (canon.missingColumns.length) throw createError({ statusCode: 400, statusMessage: `Нет обязательных колонок: ${canon.missingColumns.join(', ')}` })
  return importResults(useDb(), u, canon.rows, true)
})
