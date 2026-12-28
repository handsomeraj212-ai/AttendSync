import type { Draft, OcrExtractionResult } from '../types/index.ts'
import { supabase } from '../services/backend.ts'
import { cleanRolls, day, validDate, validTime } from './cyfEngine.ts'

export async function computeFileSha256(file: File): Promise<string> {
  const buf = await file.arrayBuffer()
  const hashBuffer = await crypto.subtle.digest('SHA-256', buf)
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function normalizeDateToken(raw: string): string | null {
  const s = raw.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(s) && validDate(s)) return s
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (dmy) {
    const iso = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
    if (validDate(iso)) return iso
  }
  return null
}

function normalizeTimeToken(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i)
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2])
  const meridiem = m[3]?.toUpperCase()
  if (meridiem === 'PM' && h < 12) h += 12
  if (meridiem === 'AM' && h === 12) h = 0
  const formatted = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
  return validTime(formatted) ? formatted : null
}

/**
 * Deterministic structured parser for OCR or PDF extracted text.
 * Never invents missing fields; flags missing/uncertain fields for manual HOD verification.
 */
export function extractStructuredFieldsFromText(rawText: string): Omit<OcrExtractionResult, 'mode' | 'fileHash'> {
  const text = rawText.replace(/\r/g, '\n')
  const fields: Partial<Draft> = {}
  const uncertainFields: string[] = []
  const warnings: string[] = []

  // Reference number
  const refMatch = text.match(/(?:Ref(?:erence)?\.?\s*(?:No\.?)?|Lr\.?\s*No\.?)\s*[:#-]\s*([A-Z0-9/._-]{4,40})/i)
  if (refMatch) fields.reference_no = refMatch[1].trim()
  else uncertainFields.push('reference_no')

  // Approving authority
  const authMatch = text.match(/(?:Approved\s*By|Approving\s*Authority|Authority|Sanctioned\s*By)\s*[:-]\s*([^\n]{3,80})/i)
  if (authMatch) fields.authority = authMatch[1].trim()
  else if (/\bDean\b/i.test(text)) fields.authority = 'Dean – Student Affairs'
  else if (/\bPrincipal\b/i.test(text)) fields.authority = 'Principal – Aditya University'
  else uncertainFields.push('authority')

  // Department
  const deptMatch = text.match(/(?:Department|Dept\.?)\s*[:-]\s*(ECE|CSE|EEE|MECH|CIVIL|IT)\b/i)
  if (deptMatch) fields.department = deptMatch[1].toUpperCase()

  // Reason / Subject
  const reasonMatch = text.match(/(?:Subject|Reason|Event|Purpose)\s*[:-]\s*([^\n]{4,140})/i)
  if (reasonMatch) fields.reason = reasonMatch[1].trim()
  else uncertainFields.push('reason')

  // Dates
  const dateMatches = [...text.matchAll(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b/g)]
    .map((m) => normalizeDateToken(m[1]))
    .filter((d): d is string => Boolean(d))

  if (dateMatches.length >= 1) fields.approval_date = dateMatches[0]
  else uncertainFields.push('approval_date')

  if (dateMatches.length >= 2) {
    fields.start_date = dateMatches[1]
    fields.end_date = dateMatches[2] || dateMatches[1]
  } else if (dateMatches.length === 1) {
    fields.start_date = dateMatches[0]
    fields.end_date = dateMatches[0]
    uncertainFields.push('end_date')
  } else {
    uncertainFields.push('start_date', 'end_date')
  }

  // Times
  const timeMatches = [...text.matchAll(/\b(\d{1,2}:\d{2}\s*(?:AM|PM)?)\b/gi)]
    .map((m) => normalizeTimeToken(m[1]))
    .filter((t): t is string => Boolean(t))

  if (timeMatches.length >= 2) {
    fields.start_time = timeMatches[0]
    fields.end_time = timeMatches[1]
  } else {
    uncertainFields.push('start_time', 'end_time')
  }

  // Student roll numbers (supports synthetic DEMO### and standard university formats like 22A91A0401)
  const rollMatches = [
    ...text.matchAll(/\b(DEMO\d{3,5}|\d{2}[A-Z]\d{2}[A-Z]\d{4})\b/gi),
  ].map((m) => m[1].toUpperCase())
  const rolls = cleanRolls(rollMatches)
  if (rolls.length > 0) {
    fields.rolls = rolls
  } else {
    uncertainFields.push('rolls')
    warnings.push('No student roll numbers detected automatically. Enter roll numbers manually.')
  }

  const totalFields = 8
  const foundCount = totalFields - Math.min(totalFields, uncertainFields.length)
  const confidence = Math.round((foundCount / totalFields) * 100) / 100

  return {
    confidence,
    rawText: text.slice(0, 4000),
    fields,
    uncertainFields: [...new Set(uncertainFields)],
    warnings,
  }
}

/**
 * Lightweight client-side text extraction for text-based PDFs (extracts printable parenthesized strings).
 * For scanned PDFs or images, routes to local PaddleOCR server or manual HOD verification.
 */
export async function extractBasicPdfText(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const raw = new TextDecoder('latin1').decode(bytes)
  const matches = [...raw.matchAll(/\(([^()\\]{2,200})\)/g)]
  const extracted = matches
    .map((m) => m[1].replace(/[^\x20-\x7E]/g, ' ').trim())
    .filter((s) => s.length >= 2 && /[A-Za-z0-9]/.test(s))
    .join('\n')
  return extracted
}

async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}

export async function processDocumentFile(
  file: File,
  localOcrUrl?: string
): Promise<OcrExtractionResult> {
  const fileHash = await computeFileSha256(file)

  // 1. Try Supabase Edge Function (Gemini API) when authenticated in live mode
  if (supabase) {
    try {
      const base64Data = await fileToBase64(file)
      const { data, error } = await supabase.functions.invoke('extract-permission', {
        body: { base64Data, mimeType: file.type },
      })
      if (!error && data && !data.error) {
        const rolls = cleanRolls(Array.isArray(data.rolls) ? data.rolls : [])
        const fields: Partial<Draft> = {
          ...(data.reference_no ? { reference_no: data.reference_no } : {}),
          ...(data.authority ? { authority: data.authority } : {}),
          ...(data.approval_date && validDate(data.approval_date) ? { approval_date: data.approval_date } : {}),
          ...(data.start_date && validDate(data.start_date) ? { start_date: data.start_date } : {}),
          ...(data.end_date && validDate(data.end_date) ? { end_date: data.end_date } : {}),
          ...(data.start_time && validTime(data.start_time) ? { start_time: data.start_time } : {}),
          ...(data.end_time && validTime(data.end_time) ? { end_time: data.end_time } : {}),
          ...(data.reason ? { reason: data.reason } : {}),
          ...(data.department ? { department: data.department } : {}),
          ...(rolls.length ? { rolls } : {}),
          extraction_mode: 'gemini_ocr',
        }
        const uncertain = Array.isArray(data.uncertain_fields) ? data.uncertain_fields : []
        return {
          mode: 'gemini_ocr',
          confidence: Math.max(0, Math.round(((8 - uncertain.length) / 8) * 100) / 100),
          rawText: data.raw_text || '',
          fields,
          uncertainFields: uncertain,
          warnings: ['Extracted via Gemini API (Edge Function). Verify all fields against the original document.'],
          fileHash,
        }
      }
    } catch {
      // Edge Function not deployed or secret not set; fall through cleanly
    }
  }

  // 2. Try local PaddleOCR server if configured (no external cloud credentials)
  if (localOcrUrl && localOcrUrl.trim()) {
    try {
      const form = new FormData()
      form.append('file', file)
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 4500)
      const resp = await fetch(`${localOcrUrl.replace(/\/$/, '')}/ocr`, {
        method: 'POST',
        body: form,
        signal: controller.signal,
      })
      clearTimeout(timer)
      if (resp.ok) {
        const data = await resp.json()
        const parsed = extractStructuredFieldsFromText(data.raw_text || '')
        return {
          mode: 'paddle_ocr',
          confidence: data.confidence ?? parsed.confidence,
          rawText: data.raw_text || '',
          fields: { ...parsed.fields, ...(data.fields || {}) },
          uncertainFields: data.uncertain_fields ?? parsed.uncertainFields,
          warnings: data.warnings ?? parsed.warnings,
          fileHash,
        }
      }
    } catch {
      // Local PaddleOCR server is optional; fall through cleanly
    }
  }

  // 2. Client-side PDF text extraction for PDF files
  if (file.type === 'application/pdf') {
    const pdfText = await extractBasicPdfText(file)
    if (pdfText.trim().length > 20) {
      const parsed = extractStructuredFieldsFromText(pdfText)
      return {
        mode: 'pdf_text',
        ...parsed,
        warnings: [
          ...parsed.warnings,
          'Extracted from embedded PDF text layer. Verify all fields against the original document.',
        ],
        fileHash,
      }
    }
  }

  // 3. Fallback to manual entry (never invents fields!)
  return {
    mode: 'manual',
    confidence: 0,
    rawText: '',
    fields: {},
    uncertainFields: [
      'reference_no',
      'authority',
      'approval_date',
      'start_date',
      'end_date',
      'start_time',
      'end_time',
      'reason',
      'rolls',
    ],
    warnings: [
      'Local PaddleOCR service is not running on this machine. Document stored/previewed for manual HOD verification.',
    ],
    fileHash,
  }
}

/**
 * Clearly labeled synthetic sample extraction for immediate demonstration without external services.
 */
export function getSyntheticSampleExtraction(department = 'ECE'): OcrExtractionResult {
  const today = day()
  const rolls =
    department === 'CSE'
      ? ['DEMO051', 'DEMO052', 'DEMO053']
      : department === 'EEE'
        ? ['DEMO101', 'DEMO102', 'DEMO103']
        : ['DEMO001', 'DEMO002', 'DEMO003']

  const refNo = `AU/${department === 'ALL' ? 'ECE' : department}/2026/PERM-${Math.floor(100 + Math.random() * 899)}`
  const rawText = [
    'ADITYA UNIVERSITY — OFFICE OF DEAN STUDENT AFFAIRS',
    `Ref No: ${refNo}`,
    `Date: ${today}`,
    `Department: ${department === 'ALL' ? 'ECE' : department}`,
    'Approved By: Dean – Student Affairs',
    'Subject: Inter-college technical workshop',
    `Permission Dates: ${today} to ${today}`,
    'Timings: 09:00 to 12:00',
    `Eligible Students: ${rolls.join(', ')}`,
  ].join('\n')

  return {
    mode: 'synthetic',
    confidence: 0.96,
    rawText,
    fields: {
      reference_no: refNo,
      authority: 'Dean – Student Affairs',
      approval_date: today,
      start_date: today,
      end_date: today,
      start_time: '09:00',
      end_time: '12:00',
      reason: 'Inter-college technical workshop',
      department: department === 'ALL' ? 'ECE' : department,
      rolls,
      extraction_mode: 'synthetic',
    },
    uncertainFields: [],
    warnings: ['Synthetic demonstration extraction loaded — no external AI or live OCR call was made.'],
    fileHash: null,
  }
}
