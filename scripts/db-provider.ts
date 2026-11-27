/**
 * Genera prisma/schema.postgres.prisma a partir del esquema canónico SQLite.
 * Uso en Vercel: npm run db:postgres && npx prisma migrate deploy --schema prisma/schema.postgres.prisma
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = resolve(process.cwd(), 'prisma/schema.prisma')
const target = resolve(process.cwd(), 'prisma/schema.postgres.prisma')

const schema = readFileSync(source, 'utf8')
const sqliteBlock = /datasource db \{[\s\S]*?\n\}/.exec(schema)
if (!sqliteBlock) throw new Error('No se encontró el bloque datasource en prisma/schema.prisma')

const postgresBlock = `datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}`

writeFileSync(target, schema.replace(sqliteBlock[0], postgresBlock), 'utf8')
console.log('OK: prisma/schema.postgres.prisma generado (PostgreSQL/Neon).')
