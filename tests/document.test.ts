import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  extractStructuredFieldsFromText,
  getSyntheticSampleExtraction,
} from '../src/lib/documentProcessor.ts'

test('structured parser extracts reference, authority, dates, times, and deduplicated rolls', () => {
  const sampleLetter = `
    ADITYA UNIVERSITY
    Ref No: AU/ECE/2026/PERM-992
    Date: 2026-12-27
    Department: ECE
    Approved By: Dean - Student Affairs
    Subject: National Robotics Competition
    Duration: 2026-12-28 to 2026-12-30
    Timings: 09:00 AM to 04:00 PM
    Students: DEMO001, demo002, DEMO001, 22A91A0401
  `
  const res = extractStructuredFieldsFromText(sampleLetter)
  assert.equal(res.fields.reference_no, 'AU/ECE/2026/PERM-992')
  assert.equal(res.fields.authority, 'Dean - Student Affairs')
  assert.equal(res.fields.department, 'ECE')
  assert.equal(res.fields.reason, 'National Robotics Competition')
  assert.equal(res.fields.approval_date, '2026-12-27')
  assert.equal(res.fields.start_date, '2026-12-28')
  assert.equal(res.fields.end_date, '2026-12-30')
  assert.equal(res.fields.start_time, '09:00')
  assert.equal(res.fields.end_time, '16:00')
  assert.deepEqual(res.fields.rolls, ['DEMO001', 'DEMO002', '22A91A0401'])
})

test('structured parser never invents missing fields and flags them as uncertain', () => {
  const incomplete = 'Random scan with no dates or roll numbers'
  const res = extractStructuredFieldsFromText(incomplete)
  assert.equal(res.fields.rolls, undefined)
  assert.ok(res.uncertainFields.includes('rolls'))
  assert.ok(res.uncertainFields.includes('authority'))
  assert.ok(res.uncertainFields.includes('start_date'))
  assert.ok(res.warnings.length > 0)
})

test('synthetic sample extraction clearly labels mode as synthetic', () => {
  const sample = getSyntheticSampleExtraction('ECE')
  assert.equal(sample.mode, 'synthetic')
  assert.deepEqual(sample.fields.rolls, ['DEMO001', 'DEMO002', 'DEMO003'])
  assert.ok(sample.warnings.some((w) => w.toLowerCase().includes('synthetic')))
})
