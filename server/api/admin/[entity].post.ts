const s = (v: unknown, max = 120) => { const x = String(v ?? '').trim(); if (!x || x.length > max) throw createError({ statusCode: 400, statusMessage: 'Заполните поле корректно' }); return x }
export default defineEventHandler(async (event) => {
  const u = requireUser(event, ['admin'])
  const entity = getRouterParam(event, 'entity')
  const b = await readBody<any>(event)
  const db = useDb()
  const run = (sql: string, ...p: any[]) => ({ id: Number(db.prepare(sql).run(...p).lastInsertRowid) })
  try {
    switch (entity) {
      case 'institutions': return run('INSERT INTO institutions (name) VALUES (?)', s(b.name))
      case 'classes': return run('INSERT INTO classes (institution_id, name, grade) VALUES (?, ?, ?)', intParam(b.institutionId ?? u.institutionId ?? 1), s(b.name, 20), Number(b.grade) || null)
      case 'subjects': return run('INSERT INTO subjects (institution_id, name) VALUES (?, ?)', intParam(b.institutionId ?? u.institutionId ?? 1), s(b.name))
      case 'topics': return run('INSERT INTO topics (subject_id, name, position) VALUES (?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM topics WHERE subject_id = ?))', intParam(b.subjectId), s(b.name), intParam(b.subjectId))
      case 'students': {
        const code = s(b.code, 20).toUpperCase()
        if (!/^[A-Z0-9А-Я-]{2,20}$/.test(code)) throw createError({ statusCode: 400, statusMessage: 'Код: буквы, цифры и дефис' })
        return run('INSERT INTO students (class_id, code, display_name) VALUES (?, ?, ?)', intParam(b.classId), code, s(b.name))
      }
      case 'teachers': {
        const email = s(b.email).toLowerCase()
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw createError({ statusCode: 400, statusMessage: 'Некорректный e-mail' })
        const pw = String(b.password ?? '')
        if (pw.length < 8) throw createError({ statusCode: 400, statusMessage: 'Пароль не короче 8 символов' })
        return tx(db, () => {
          const r = run("INSERT INTO users (email, password_hash, name, role, institution_id) VALUES (?, ?, ?, 'teacher', ?)", email, hashPassword(pw), s(b.name), u.institutionId ?? 1)
          for (const c of Array.isArray(b.classIds) ? b.classIds : []) db.prepare('INSERT OR IGNORE INTO teacher_classes (teacher_id, class_id) VALUES (?, ?)').run(r.id, intParam(c))
          return r
        })
      }
      case 'assign': {
        db.prepare('INSERT OR IGNORE INTO teacher_classes (teacher_id, class_id) VALUES (?, ?)').run(intParam(b.teacherId), intParam(b.classId))
        return { ok: true }
      }
      default: throw createError({ statusCode: 404, statusMessage: 'Неизвестная сущность' })
    }
  } catch (e: any) {
    if (e?.statusCode) throw e
    if (String(e?.message).includes('UNIQUE')) throw createError({ statusCode: 409, statusMessage: 'Такая запись уже существует' })
    if (String(e?.message).includes('FOREIGN KEY')) throw createError({ statusCode: 400, statusMessage: 'Связанная запись не найдена' })
    throw e
  }
})
