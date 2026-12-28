import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8')

const sqlAll = [
  read('supabase/migrations/202612270001_initial.sql'),
  read('supabase/migrations/202612270002_full_academic_schema.sql'),
  read('supabase/migrations/202612270003_import_bundle_and_hardening.sql'),
].join('\n')

test('all 14 required tables exist and have Row Level Security enabled', () => {
  const requiredTables = [
    'profiles',
    'departments',
    'students',
    'faculty',
    'courses',
    'course_offerings',
    'student_enrollments',
    'timetable_slots',
    'academic_calendar',
    'permission_letters',
    'permission_students',
    'permission_periods',
    'notifications',
    'audit_logs',
  ]
  for (const tbl of requiredTables) {
    assert.match(sqlAll, new RegExp(`create table (?:if not exists )?public\\.${tbl}\\b`, 'i'), `Missing table ${tbl}`)
    assert.match(sqlAll, new RegExp(`alter table public\\.${tbl} enable row level security`, 'i'), `RLS missing on ${tbl}`)
  }
})

test('faculty cannot upload documents, publish, revoke, or read confidential permission letters', () => {
  // Storage bucket is private and HOD-only
  assert.match(sqlAll, /'permission-letters','permission-letters',false/i)
  assert.match(sqlAll, /create policy hod_upload on storage\.objects[\s\S]*staff_role\(\)='hod'/i)

  // permission_letters policy restricts to admin and hod only (no faculty branch)
  const letterPolicy = sqlAll.match(/create policy permission_letters_read[\s\S]*?;/i)?.[0] || ''
  assert.ok(letterPolicy.length > 0)
  assert.ok(!letterPolicy.includes("'faculty'"), 'Faculty must not read confidential permission_letters')

  // publish_permission_v2 and revoke_permission_v2 enforce HOD role on server
  assert.match(sqlAll, /publish_permission_v2[\s\S]*p\.role is distinct from 'hod'/i)
  assert.match(sqlAll, /revoke_permission_v2[\s\S]*p\.role is distinct from 'hod'/i)

  // Admin bundle import enforces Admin role on server
  assert.match(sqlAll, /import_academic_bundle[\s\S]*p\.role is distinct from 'admin'/i)
})

test('no privileged service_role keys exist in frontend env template or backend client', () => {
  const envEx = read('.env.example')
  const backend = read('src/services/backend.ts')
  assert.ok(!envEx.includes('VITE_SUPABASE_SERVICE_ROLE'))
  assert.ok(!backend.includes('service_role'))
})
