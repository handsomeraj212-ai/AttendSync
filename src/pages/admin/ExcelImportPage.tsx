import React, { useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react'
import type { AppState } from '../../types/index.ts'
import {
  downloadTemplate,
  exportValidationErrors,
  parseAndValidateWorkbook,
  type ImportEntityType,
  type ParsedWorkbookResult,
} from '../../lib/excelEngine.ts'

interface ExcelImportPageProps {
  state: AppState
  onCommitImport: (parsed: ParsedWorkbookResult) => Promise<void>
  onToast: (msg: string) => void
}

const TEMPLATE_ITEMS: Array<{ key: ImportEntityType; label: string; desc: string }> = [
  { key: 'Combined', label: 'Full Combined Workbook', desc: 'All 8 sheets in one .xlsx file' },
  { key: 'Students', label: 'Students', desc: 'roll, name, department, semester' },
  { key: 'Departments', label: 'Departments', desc: 'code, name, hod_name' },
  { key: 'Faculty', label: 'Faculty', desc: 'faculty_id, name, department, designation' },
  { key: 'Courses', label: 'Courses', desc: 'code, title, department, credits' },
  { key: 'CourseOfferings', label: 'Course Offerings', desc: 'offering_code, course_code, faculty_id' },
  { key: 'StudentEnrollments', label: 'Student Enrollments', desc: 'student_roll, offering_code' },
  { key: 'CYF', label: 'Individual CYF Timetables', desc: 'id, roll, faculty_id, course, weekday, times' },
  { key: 'Holidays', label: 'Academic Holidays', desc: 'date, title, department' },
]

export const ExcelImportPage: React.FC<ExcelImportPageProps> = ({
  state,
  onCommitImport,
  onToast,
}) => {
  const [parsed, setParsed] = useState<ParsedWorkbookResult | null>(null)
  const [fileName, setFileName] = useState('')
  const [busy, setBusy] = useState(false)
  const [summaryMsg, setSummaryMsg] = useState('')

  const handleFileChange = async (file: File | null) => {
    if (!file) return
    setBusy(true)
    setSummaryMsg('')
    setFileName(file.name)
    try {
      const res = await parseAndValidateWorkbook(file, state)
      setParsed(res)
      if (res.errors.length === 0) {
        onToast(`Validated ${res.totalRowsScanned} rows cleanly. Review and confirm import.`)
      } else {
        onToast(`Found ${res.errors.length} validation error(s). Review before importing.`)
      }
    } catch (e) {
      onToast(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const handleConfirm = async () => {
    if (!parsed || parsed.errors.length > 0) return
    setBusy(true)
    try {
      await onCommitImport(parsed)
      setSummaryMsg(
        `Transactional import complete: ${parsed.students.length} students, ${parsed.faculty.length} faculty, ${parsed.departments.length} departments, ${parsed.courses.length} courses, ${parsed.slots.length} CYF slots, ${parsed.holidays.length} holidays.`
      )
      setParsed(null)
      setFileName('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">Excel Bulk Data Import</h1>
        <p className="text-sm text-[#858197] mt-1">
          Download official templates, validate thousands of rows with strict error reporting (invalid rows are never silently discarded), and commit transactionally.
        </p>
      </div>

      {/* Template Downloads */}
      <section className="card-surface p-6 space-y-4">
        <h2 className="text-base font-bold flex items-center gap-2">
          <FileSpreadsheet size={18} className="text-[#7849eb]" /> Download Official Templates
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TEMPLATE_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => downloadTemplate(item.key, state)}
              className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-[#ece8f6] dark:border-[#322b52] hover:border-[#7849eb] hover:bg-[#faf8ff] dark:hover:bg-[#241e3d] text-left transition-all"
            >
              <div className="min-w-0">
                <strong className="block text-xs font-bold truncate">{item.label}</strong>
                <span className="text-[11px] text-[#858197] block truncate">{item.desc}</span>
              </div>
              <Download size={16} className="text-[#7849eb] shrink-0" />
            </button>
          ))}
        </div>
      </section>

      {/* Upload Dropzone */}
      <section className="card-surface p-6 space-y-4">
        <h2 className="text-base font-bold">Upload & Validate Workbook</h2>
        <label className="flex flex-col items-center justify-center gap-3 p-8 border-2 border-dashed border-[#d6c8fa] dark:border-[#443773] rounded-3xl bg-[#faf8ff] dark:bg-[#221c3a] cursor-pointer hover:border-[#7849eb]">
          <Upload size={28} className="text-[#7849eb]" />
          <div className="text-center">
            <strong className="block text-sm font-bold">
              {fileName || 'Select or drop an .xlsx / .xls workbook'}
            </strong>
            <span className="text-xs text-[#858197] mt-1 block">
              ISO dates (YYYY-MM-DD) and 24-hour times (HH:MM) must be formatted as text cells.
            </span>
          </div>
          <input
            type="file"
            accept=".xlsx,.xls"
            disabled={busy}
            className="hidden"
            onChange={(e) => {
              void handleFileChange(e.target.files?.[0] || null)
              e.target.value = ''
            }}
          />
        </label>

        {summaryMsg && (
          <div className="rounded-2xl bg-[#e7f9f3] dark:bg-[#15352c] text-[#178a6b] dark:text-[#65e4bf] p-4 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 size={17} />
            {summaryMsg}
          </div>
        )}
      </section>

      {/* Validation Preview & Confirmation */}
      {parsed && (
        <section className="card-surface p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">Import Validation Preview</h2>
              <p className="text-xs text-[#858197] mt-0.5">
                Scanned {parsed.totalRowsScanned} rows · {parsed.duplicateCount} duplicates flagged ·{' '}
                {parsed.errors.length} errors
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {parsed.errors.length > 0 && (
                <button
                  type="button"
                  onClick={() => exportValidationErrors(parsed.errors)}
                  className="btn-danger !text-xs"
                >
                  <Download size={14} /> Export Errors (.xlsx)
                </button>
              )}
              <button
                type="button"
                disabled={busy || parsed.errors.length > 0}
                onClick={() => void handleConfirm()}
                className="btn-primary !text-xs"
              >
                <CheckCircle2 size={15} />
                {busy ? 'Importing…' : 'Confirm Transactional Import'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              ['Students', parsed.students.length],
              ['CYF Slots', parsed.slots.length],
              ['Faculty', parsed.faculty.length],
              ['Departments', parsed.departments.length],
              ['Courses', parsed.courses.length],
              ['Offerings', parsed.courseOfferings.length],
              ['Enrollments', parsed.enrollments.length],
              ['Holidays', parsed.holidays.length],
            ].map(([label, count]) => (
              <div key={String(label)} className="rounded-2xl bg-[#f7f5fc] dark:bg-[#241e3d] p-3">
                <span className="text-[#858197]">{label}</span>
                <strong className="block text-lg font-bold mt-0.5">{count}</strong>
              </div>
            ))}
          </div>

          {parsed.errors.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#b43658]">
                <AlertTriangle size={15} /> Import Blocked — Fix {parsed.errors.length} Validation Error(s)
              </div>
              <div className="overflow-x-auto border border-[#f5d0dc] rounded-2xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fff0f4] text-[#a43758]">
                    <tr>
                      <th className="py-2.5 px-3">Sheet</th>
                      <th className="py-2.5 px-3">Row</th>
                      <th className="py-2.5 px-3">Field</th>
                      <th className="py-2.5 px-3">Value</th>
                      <th className="py-2.5 px-3">Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f8e1e8]">
                    {parsed.errors.slice(0, 50).map((err, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 font-semibold">{err.sheet}</td>
                        <td className="py-2 px-3">{err.row}</td>
                        <td className="py-2 px-3 font-mono">{err.field}</td>
                        <td className="py-2 px-3 font-mono">{err.value || '—'}</td>
                        <td className="py-2 px-3 text-[#a43758]">{err.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
