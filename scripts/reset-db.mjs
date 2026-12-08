import { rmSync } from 'node:fs'
import { resolve } from 'node:path'
const p = resolve(process.env.DB_PATH || '.data/edulens.sqlite')
for (const f of [p, p + '-wal', p + '-shm']) rmSync(f, { force: true })
console.log('База удалена. Демо-данные будут созданы заново при следующем запуске:', p)
