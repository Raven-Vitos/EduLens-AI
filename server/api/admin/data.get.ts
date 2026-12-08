export default defineEventHandler((event) => {
  requireUser(event, ['admin'])
  const db = useDb()
  const q = (s: string) => db.prepare(s).all()
  return {
    institutions: q('SELECT id, name FROM institutions ORDER BY id'),
    classes: q('SELECT c.id, c.name, c.grade, c.institution_id AS institutionId, (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS students FROM classes c ORDER BY c.name'),
    teachers: q(`SELECT u.id, u.name, u.email, (SELECT group_concat(c.name, ', ') FROM teacher_classes tc JOIN classes c ON c.id = tc.class_id WHERE tc.teacher_id = u.id) AS classes FROM users u WHERE u.role = 'teacher' ORDER BY u.id`),
    students: q('SELECT s.id, s.code, s.display_name AS name, s.class_id AS classId, c.name AS className FROM students s JOIN classes c ON c.id = s.class_id ORDER BY s.code'),
    subjects: q('SELECT id, name, institution_id AS institutionId FROM subjects ORDER BY id'),
    topics: q('SELECT id, name, subject_id AS subjectId, position FROM topics ORDER BY subject_id, position')
  }
})
