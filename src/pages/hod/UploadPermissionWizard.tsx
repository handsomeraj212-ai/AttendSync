import React, { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  FileCheck2,
  FileText,
  FileUp,
  Info,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import type { AppState, Draft, OcrExtractionResult, Profile } from '../../types/index.ts'
import {
  blankDraft,
  cleanRolls,
  detectDuplicateOverlaps,
  groupPeriods,
  isRetrospectivePermission,
  mapPeriods,
  validateDraft,
} from '../../lib/cyfEngine.ts'
import {
  getSyntheticSampleExtraction,
  processDocumentFile,
} from '../../lib/documentProcessor.ts'
import { uploadFile } from '../../services/backend.ts'
import { PeriodCard } from '../../components/PeriodCard.tsx'

interface UploadPermissionWizardProps {
  profile: Profile
  state: AppState
  isDemo: boolean
  onPublish: (draft: Draft, filePath: string | null, fileSha256: string | null) => Promise<void>
  onToast: (msg: string) => void
  onCopyRolls: (rolls: string[]) => void
}

const STEPS = [
  'Upload Document',
  'Document Understanding',
  'HOD Verification',
  'Faculty Mapping',
  'Publish',
]

export const UploadPermissionWizard: React.FC<UploadPermissionWizardProps> = ({
  profile,
  state,
  isDemo,
  onPublish,
  onToast,
  onCopyRolls,
}) => {
  const [step, setStep] = useState(0)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [storedPath, setStoredPath] = useState<string | null>(null)
  const [extraction, setExtraction] = useState<OcrExtractionResult | null>(null)
  const [draft, setDraft] = useState<Draft>(() => ({
    ...blankDraft(),
    department: profile.department,
  }))
  const [rollText, setRollText] = useState('')
  const [verified, setVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [uploadProgress, setUploadProgress] = useState(0)

  const normalizedDraft = useMemo<Draft>(
    () => ({
      ...draft,
      department: profile.department,
      rolls: cleanRolls(rollText.split(/[\s,;]+/)),
    }),
    [draft, rollText, profile.department]
  )

  const validationErrors = useMemo(
    () =>
      validateDraft(
        normalizedDraft,
        state.students,
        profile.department,
        state.settings.maxPermissionDays
      ),
    [normalizedDraft, state.students, profile.department, state.settings.maxPermissionDays]
  )

  const previewAssignments = useMemo(
    () =>
      mapPeriods(
        normalizedDraft,
        state.slots,
        state.holidays,
        'preview',
        {
          minOverlapMinutes: state.settings.minOverlapMinutes,
          department: profile.department,
        },
        state.calendar
      ),
    [normalizedDraft, state.slots, state.holidays, state.settings.minOverlapMinutes, profile.department, state.calendar]
  )

  const unmappedRolls = useMemo(
    () => normalizedDraft.rolls.filter((r) => !previewAssignments.some((a) => a.roll === r)),
    [normalizedDraft.rolls, previewAssignments]
  )

  const overlapWarnings = useMemo(
    () => detectDuplicateOverlaps(previewAssignments, state.assignments, state.letters),
    [previewAssignments, state.assignments, state.letters]
  )

  const duplicateHashLetter = useMemo(
    () =>
      extraction?.fileHash
        ? state.letters.find(
            (l) => l.document_sha256 === extraction.fileHash && l.status === 'published'
          )
        : undefined,
    [extraction?.fileHash, state.letters]
  )

  const retrospective = isRetrospectivePermission(normalizedDraft)

  const handleSelectFile = (f: File | null) => {
    setError('')
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    if (!f) {
      setFile(null)
      setPreviewUrl(null)
      setStoredPath(null)
      return
    }
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(f.type)) {
      setError('Unsupported file format. Please upload a PDF, PNG, or JPEG file.')
      return
    }
    if (f.size > 8 * 1024 * 1024) {
      setError('File exceeds the 8 MB maximum size limit.')
      return
    }
    setFile(f)
    setPreviewUrl(URL.createObjectURL(f))
    setStoredPath(null)
    setUploadProgress(0)
  }

  const handleRunDocumentUnderstanding = async () => {
    if (!file) {
      setError('Please select a permission letter file first.')
      return
    }
    setBusy(true)
    setError('')
    setUploadProgress(25)
    try {
      let path = storedPath
      if (!isDemo && !path) {
        path = await uploadFile(file, profile)
        setStoredPath(path)
      }
      setUploadProgress(65)
      const result = await processDocumentFile(file, state.settings.localOcrUrl)
      setUploadProgress(100)
      setExtraction(result)
      setDraft((prev) => ({
        ...prev,
        ...result.fields,
        extraction_mode: result.mode,
        document_sha256: result.fileHash,
      }))
      if (result.fields.rolls?.length) {
        setRollText(result.fields.rolls.join('\n'))
      }
      setStep(1)
      onToast(
        result.mode === 'paddle_ocr'
          ? 'Local PaddleOCR extraction complete.'
          : result.mode === 'pdf_text'
            ? 'PDF text layer extracted. Review fields carefully.'
            : 'Document ready for manual HOD verification.'
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const handleLoadSyntheticSample = () => {
    setError('')
    const sample = getSyntheticSampleExtraction(profile.department)
    setExtraction(sample)
    setDraft({
      ...blankDraft(),
      ...sample.fields,
      department: profile.department,
      extraction_mode: 'synthetic',
    })
    setRollText((sample.fields.rolls || []).join('\n'))
    setVerified(false)
    setStep(2) // Jump straight to HOD Verification so user can inspect & preview immediately
    onToast('Synthetic sample loaded — no external AI or live OCR call made.')
  }

  const handleManualDigitalEntry = () => {
    setError('')
    setExtraction({
      mode: 'manual',
      confidence: 1,
      rawText: '',
      fields: {},
      uncertainFields: [],
      warnings: ['Direct digital permission creation by authorized HOD.'],
      fileHash: null,
    })
    setDraft({ ...blankDraft(), department: profile.department, extraction_mode: 'manual' })
    setStep(2)
  }

  const handleConfirmPublish = async () => {
    if (validationErrors.length || !previewAssignments.length || unmappedRolls.length || !verified) {
      setError('Complete all validations and check HOD authorization confirmation before publishing.')
      return
    }
    if (duplicateHashLetter) {
      setError(`Duplicate document blocked: identical file already published as ${duplicateHashLetter.reference_no || duplicateHashLetter.id}.`)
      return
    }
    setBusy(true)
    setError('')
    try {
      await onPublish(normalizedDraft, storedPath, extraction?.fileHash || null)
      // Reset wizard
      setStep(0)
      setFile(null)
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
      setStoredPath(null)
      setExtraction(null)
      setDraft({ ...blankDraft(), department: profile.department })
      setRollText('')
      setVerified(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const deptStudents = useMemo(
    () => state.students.filter((s) => profile.department === 'ALL' || s.department === profile.department),
    [state.students, profile.department]
  )

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">Upload & Verify Permission</h1>
        <p className="text-sm text-[#858197] mt-1">
          Upload an approved letter, extract structured details, verify individual CYF faculty mapping, and publish.
        </p>
      </div>

      {/* 5-Step Progress Bar */}
      <div className="flex flex-wrap items-center gap-2 md:gap-3">
        {STEPS.map((label, idx) => {
          const isCurrent = idx === step
          const isDone = idx < step
          return (
            <div
              key={label}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                isCurrent
                  ? 'bg-[#7849eb] text-white shadow-glow'
                  : isDone
                    ? 'bg-[#e7f9f3] dark:bg-[#15352c] text-[#178a6b] dark:text-[#65e4bf]'
                    : 'bg-white dark:bg-[#1c1830] border border-[#eae7f4] dark:border-[#2c2647] text-[#858197]'
              }`}
            >
              <span className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] bg-black/10">
                {isDone ? <CheckCircle2 size={13} /> : idx + 1}
              </span>
              <span>{label}</span>
            </div>
          )
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-[#fff0f4] dark:bg-[#3a1a27] border border-[#f5d0dc] dark:border-[#5e273d] text-[#a43758] dark:text-[#ff9bb5] px-4 py-3 text-xs font-semibold flex items-center gap-2.5"
        >
          <AlertTriangle size={17} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: UPLOAD DOCUMENT */}
      {step === 0 && (
        <section className="card-surface p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">Step 1 · Upload Approved Permission Letter</h2>
              <p className="text-xs text-[#858197] mt-1">
                Supports PDF, PNG, JPG, JPEG up to 8 MB. Private storage with SHA-256 duplicate detection.
              </p>
            </div>
            {isDemo && (
              <button type="button" onClick={handleLoadSyntheticSample} className="btn-mint">
                <Sparkles size={15} /> Load sample letter
              </button>
            )}
          </div>

          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              handleSelectFile(e.dataTransfer.files?.[0] || null)
            }}
            className="flex flex-col items-center justify-center gap-3 p-8 md:p-10 border-2 border-dashed border-[#d6c8fa] dark:border-[#443773] rounded-3xl bg-[#faf8ff] dark:bg-[#221c3a] text-center cursor-pointer hover:border-[#7849eb] transition-colors"
          >
            <div className="w-14 h-14 rounded-full bg-[#ede6ff] dark:bg-[#33275e] text-[#7849eb] flex items-center justify-center">
              <Upload size={26} />
            </div>
            <div>
              <strong className="block text-sm font-bold text-[#322050] dark:text-white">
                {file ? file.name : 'Drag & drop permission letter here, or click to browse'}
              </strong>
              <span className="text-xs text-[#858197] mt-1 block">
                {file
                  ? `${(file.size / 1024).toFixed(1)} KB · ${file.type}`
                  : 'PDF, PNG, JPG, JPEG · Maximum 8 MB'}
              </span>
            </div>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,image/png,image/jpeg,application/pdf"
              className="hidden"
              onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
            />
          </label>

          {/* Mobile Camera Capture option */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="btn-secondary cursor-pointer">
              <Camera size={15} /> Capture with Camera
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
              />
            </label>

            <div className="flex flex-wrap items-center gap-2.5">
              <button type="button" onClick={handleManualDigitalEntry} className="btn-secondary">
                <FileText size={15} /> Digital Permission (Manual)
              </button>
              <button
                type="button"
                disabled={!file || busy}
                onClick={() => void handleRunDocumentUnderstanding()}
                className="btn-primary"
              >
                <FileUp size={16} />
                {busy ? `Processing (${uploadProgress}%)…` : 'Analyze & Continue'}
                <ArrowRight size={15} />
              </button>
            </div>
          </div>

          {uploadProgress > 0 && busy && (
            <div className="w-full h-2 rounded-full bg-[#efeafd] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#7849eb] to-[#2dc49a] transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          )}

          {isDemo && (
            <p className="rounded-2xl bg-[#fbf7ed] dark:bg-[#2c2519] text-[#7f6a39] dark:text-[#e6c985] px-4 py-3 text-xs flex items-center gap-2">
              <Info size={15} className="shrink-0" />
              Synthetic Demo Mode: Use “Load sample letter” for instant end-to-end demonstration, or upload a file to test SHA-256 hashing and local PDF/PaddleOCR parsing.
            </p>
          )}
        </section>
      )}

      {/* STEP 2: DOCUMENT UNDERSTANDING */}
      {step === 1 && extraction && (
        <section className="card-surface p-6 md:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Cpu size={20} className="text-[#7849eb]" />
                Step 2 · Document Understanding Results
              </h2>
              <p className="text-xs text-[#858197] mt-1">
                Modular local extraction (never invents missing values; uncertain fields are flagged for HOD review).
              </p>
            </div>
            <span className="pill-badge bg-[#f2edfc] dark:bg-[#2c2350] text-[#7849eb] dark:text-[#cbb9ff]">
              Mode: {extraction.mode.replace('_', ' ')} · {Math.round(extraction.confidence * 100)}% fields
            </span>
          </div>

          {duplicateHashLetter && (
            <div className="rounded-2xl bg-[#fff0f4] border border-[#f5d0dc] text-[#a43758] p-4 text-xs font-semibold flex items-start gap-2.5">
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <div>
                <strong>Duplicate Document Detected (SHA-256 Match)</strong>
                <p className="font-normal mt-1">
                  This exact file was already published as{' '}
                  <strong>{duplicateHashLetter.reference_no || duplicateHashLetter.id}</strong> ({duplicateHashLetter.reason}). Publishing duplicates is blocked.
                </p>
              </div>
            </div>
          )}

          {extraction.fileHash && (
            <div className="text-[11px] font-mono text-[#7c7496] bg-[#f7f5fc] dark:bg-[#241e3d] px-3.5 py-2 rounded-xl break-all">
              SHA-256: {extraction.fileHash}
            </div>
          )}

          {extraction.warnings.length > 0 && (
            <div className="rounded-2xl bg-[#fbf7ed] dark:bg-[#2c2519] text-[#7f6a39] dark:text-[#e6c985] p-4 text-xs space-y-1">
              {extraction.warnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          )}

          {extraction.uncertainFields.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-[#554969] dark:text-[#c7c0de] mb-2">
                Fields Flagged for Manual HOD Verification:
              </p>
              <div className="flex flex-wrap gap-2">
                {extraction.uncertainFields.map((f) => (
                  <span
                    key={f}
                    className="pill-badge bg-[#fff4e6] dark:bg-[#382a19] text-[#b46318] dark:text-[#f5b776]"
                  >
                    {f.replace('_', ' ')}
                  </span>
                ))}
              </div>
            </div>
          )}

          {extraction.rawText && (
            <details className="rounded-2xl border border-[#ece8f6] dark:border-[#322b52] p-3.5 text-xs">
              <summary className="font-semibold cursor-pointer text-[#5b4796] dark:text-[#c5b3fa]">
                View Raw Extracted Text
              </summary>
              <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] text-[#6d6682] dark:text-[#b2abc9] max-h-48 overflow-y-auto">
                {extraction.rawText}
              </pre>
            </details>
          )}

          <div className="flex items-center justify-between pt-2">
            <button type="button" onClick={() => setStep(0)} className="btn-secondary">
              <ArrowLeft size={15} /> Back
            </button>
            <button type="button" onClick={() => setStep(2)} className="btn-primary">
              Proceed to HOD Verification <ArrowRight size={15} />
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: HOD VERIFICATION (Split-Screen Document + Editable Fields) */}
      {step === 2 && (
        <div className={`grid gap-5 ${previewUrl ? 'lg:grid-cols-12' : ''}`}>
          {previewUrl && (
            <section className="card-surface p-5 lg:col-span-5 flex flex-col">
              <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
                <FileCheck2 size={16} className="text-[#7849eb]" /> Original Document Preview
              </h3>
              <div className="flex-1 min-h-[320px] rounded-2xl overflow-hidden border border-[#eae6f4] dark:border-[#322b52] bg-[#f8f7fc] dark:bg-[#141024] flex items-center justify-center">
                {file?.type === 'application/pdf' ? (
                  <iframe
                    src={previewUrl}
                    title="Uploaded permission letter PDF"
                    className="w-full h-[460px]"
                  />
                ) : (
                  <img
                    src={previewUrl}
                    alt="Uploaded permission letter"
                    className="max-h-[460px] w-auto object-contain"
                  />
                )}
              </div>
            </section>
          )}

          <section className={`card-surface p-6 md:p-7 space-y-4 ${previewUrl ? 'lg:col-span-7' : ''}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">Step 3 · HOD Verification & Correction</h2>
                <p className="text-xs text-[#858197] mt-0.5">
                  Compare every field with the approved original letter before calculating faculty mapping.
                </p>
              </div>
              {extraction?.mode === 'synthetic' && (
                <span className="pill-badge bg-[#e7f9f3] text-[#178a6b]">Synthetic Sample</span>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block text-xs font-semibold text-[#554969] dark:text-[#c7c0de]">
                Letter Reference Number
                <input
                  type="text"
                  className="input-field mt-1"
                  placeholder="e.g. AU/ECE/2026/PERM-045"
                  value={draft.reference_no || ''}
                  onChange={(e) => setDraft((x) => ({ ...x, reference_no: e.target.value }))}
                />
              </label>

              <label className="block text-xs font-semibold text-[#554969] dark:text-[#c7c0de]">
                Approving Authority *
                <input
                  type="text"
                  className="input-field mt-1"
                  placeholder="Dean – Student Affairs / Principal / HOD"
                  value={draft.authority}
                  onChange={(e) => setDraft((x) => ({ ...x, authority: e.target.value }))}
                />
              </label>

              <label className="block text-xs font-semibold text-[#554969] dark:text-[#c7c0de]">
                Approval Date *
                <input
                  type="date"
                  className="input-field mt-1"
                  value={draft.approval_date}
                  onChange={(e) => setDraft((x) => ({ ...x, approval_date: e.target.value }))}
                />
              </label>

              <label className="block text-xs font-semibold text-[#554969] dark:text-[#c7c0de]">
                Department (Scoped)
                <input
                  type="text"
                  disabled
                  className="input-field mt-1 opacity-75"
                  value={profile.department}
                />
              </label>

              <label className="block text-xs font-semibold text-[#554969] dark:text-[#c7c0de]">
                Permission Start Date *
                <input
                  type="date"
                  className="input-field mt-1"
                  value={draft.start_date}
                  onChange={(e) => setDraft((x) => ({ ...x, start_date: e.target.value }))}
                />
              </label>

              <label className="block text-xs font-semibold text-[#554969] dark:text-[#c7c0de]">
                Permission End Date *
                <input
                  type="date"
                  className="input-field mt-1"
                  value={draft.end_date}
                  onChange={(e) => setDraft((x) => ({ ...x, end_date: e.target.value }))}
                />
              </label>

              <label className="block text-xs font-semibold text-[#554969] dark:text-[#c7c0de]">
                Daily Start Time *
                <input
                  type="time"
                  className="input-field mt-1"
                  value={draft.start_time}
                  onChange={(e) => setDraft((x) => ({ ...x, start_time: e.target.value }))}
                />
              </label>

              <label className="block text-xs font-semibold text-[#554969] dark:text-[#c7c0de]">
                Daily End Time *
                <input
                  type="time"
                  className="input-field mt-1"
                  value={draft.end_time}
                  onChange={(e) => setDraft((x) => ({ ...x, end_time: e.target.value }))}
                />
              </label>
            </div>

            <label className="block text-xs font-semibold text-[#554969] dark:text-[#c7c0de]">
              Reason / Event Description *
              <textarea
                rows={2}
                className="input-field mt-1"
                placeholder="Hackathon, workshop, sports representation, etc."
                value={draft.reason}
                onChange={(e) => setDraft((x) => ({ ...x, reason: e.target.value }))}
              />
            </label>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#554969] dark:text-[#c7c0de]">
                  Student Roll Numbers ({normalizedDraft.rolls.length} unique) *
                </label>
                <span className="text-[11px] text-[#858197]">
                  Department has {deptStudents.length} registered students
                </span>
              </div>
              <textarea
                rows={4}
                className="input-field font-mono text-xs"
                placeholder="One roll number per line, or separated by commas (e.g. DEMO001, DEMO002, DEMO003)"
                value={rollText}
                onChange={(e) => setRollText(e.target.value)}
              />
            </div>

            {retrospective && (
              <div className="rounded-xl bg-[#f2edfc] dark:bg-[#272046] text-[#5e3eb8] dark:text-[#cbb9ff] px-3.5 py-2.5 text-xs font-medium">
                Retrospective Permission Notice: End date is in the past. Historical timetable slots will be matched accurately.
              </div>
            )}

            {validationErrors.length > 0 && (
              <div className="rounded-xl bg-[#fff0f4] dark:bg-[#3a1a27] border border-[#f5d0dc] text-[#a43758] dark:text-[#ff9bb5] px-4 py-3 text-xs space-y-1">
                {validationErrors.map((e, i) => (
                  <p key={i}>• {e}</p>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button type="button" onClick={() => setStep(0)} className="btn-secondary">
                <ArrowLeft size={15} /> Back
              </button>
              <button
                type="button"
                disabled={validationErrors.length > 0}
                onClick={() => {
                  setVerified(false)
                  setStep(3)
                }}
                className="btn-primary"
              >
                Preview mapping <ArrowRight size={15} />
              </button>
            </div>
          </section>
        </div>
      )}

      {/* STEP 4: INDIVIDUAL CYF FACULTY MAPPING PREVIEW */}
      {step === 3 && (
        <section className="card-surface p-6 md:p-8 space-y-5">
          <div>
            <h2 className="text-lg font-bold">Step 4 · Individual CYF Faculty Mapping Preview</h2>
            <p className="text-xs text-[#858197] mt-1">
              {normalizedDraft.rolls.length} students · {previewAssignments.length} student-period records ·{' '}
              {groupPeriods(previewAssignments).length} class groups ·{' '}
              {new Set(previewAssignments.map((a) => a.faculty_id)).size} affected faculty
            </p>
          </div>

          {unmappedRolls.length > 0 && (
            <div className="rounded-2xl bg-[#fff0f4] border border-[#f5d0dc] text-[#a43758] p-4 text-xs font-semibold flex items-start gap-2.5">
              <AlertTriangle size={17} className="shrink-0 mt-0.5" />
              <div>
                No matching classes found for: <strong>{unmappedRolls.join(', ')}</strong>. Verify their individual CYF timetable slots, holiday calendar, and permission time window.
              </div>
            </div>
          )}

          {overlapWarnings.length > 0 && (
            <div className="rounded-2xl bg-[#fbf7ed] dark:bg-[#2c2519] text-[#7f6a39] dark:text-[#e6c985] p-4 text-xs space-y-1">
              <strong className="block">Overlap Alert ({overlapWarnings.length} existing student-period matches):</strong>
              {overlapWarnings.slice(0, 5).map((w, i) => (
                <p key={i}>
                  • {w.roll} on {w.date} ({w.period}) already has published permission: “{w.existingReason}”
                </p>
              ))}
            </div>
          )}

          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {groupPeriods(previewAssignments).map((g, idx) => (
              <PeriodCard
                key={idx}
                group={g}
                role="hod"
                onCopyRolls={onCopyRolls}
              />
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <button type="button" onClick={() => setStep(2)} className="btn-secondary">
              <ArrowLeft size={15} /> Back to Verification
            </button>
            <button
              type="button"
              disabled={!previewAssignments.length || unmappedRolls.length > 0}
              onClick={() => setStep(4)}
              className="btn-primary"
            >
              Continue to Publish <ArrowRight size={15} />
            </button>
          </div>
        </section>
      )}

      {/* STEP 5: CONFIRM & PUBLISH */}
      {step === 4 && (
        <section className="card-surface p-6 md:p-8 space-y-6 max-w-3xl">
          <div>
            <h2 className="text-lg font-bold">Step 5 · Confirm Authorization & Publish</h2>
            <p className="text-xs text-[#858197] mt-1">
              Publishing commits the permission letter, individual student-period snapshots, faculty notifications, and audit log transactionally.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 bg-[#f7f5fc] dark:bg-[#241e3d] rounded-2xl p-4 text-xs">
            <div>
              <span className="text-[#858197]">Reference / Authority</span>
              <strong className="block text-sm mt-0.5">
                {normalizedDraft.reference_no || 'Digital Permission'} · {normalizedDraft.authority}
              </strong>
            </div>
            <div>
              <span className="text-[#858197]">Window</span>
              <strong className="block text-sm mt-0.5">
                {normalizedDraft.start_date} to {normalizedDraft.end_date} ({normalizedDraft.start_time}–{normalizedDraft.end_time})
              </strong>
            </div>
            <div>
              <span className="text-[#858197]">Distribution Scope</span>
              <strong className="block text-sm mt-0.5">
                {normalizedDraft.rolls.length} students → {new Set(previewAssignments.map((a) => a.faculty_id)).size} faculty ({previewAssignments.length} periods)
              </strong>
            </div>
            <div>
              <span className="text-[#858197]">Reason</span>
              <strong className="block text-sm mt-0.5">{normalizedDraft.reason}</strong>
            </div>
          </div>

          <label className="flex items-start gap-3 p-4 rounded-2xl bg-[#f2edfc] dark:bg-[#272046] cursor-pointer text-xs font-semibold text-[#3f2a7a] dark:text-[#d5c5ff]">
            <input
              type="checkbox"
              checked={verified}
              onChange={(e) => setVerified(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#7849eb]"
            />
            <span>
              I verified the original authorization, student roll numbers, department membership, and permission duration as the authorized Department HOD.
            </span>
          </label>

          <div className="flex items-center justify-between pt-2">
            <button type="button" onClick={() => setStep(3)} className="btn-secondary">
              <ArrowLeft size={15} /> Back to Mapping
            </button>
            <button
              type="button"
              disabled={busy || !verified || !previewAssignments.length || unmappedRolls.length > 0 || Boolean(duplicateHashLetter)}
              onClick={() => void handleConfirmPublish()}
              className="btn-primary"
            >
              <ShieldCheck size={17} />
              {busy ? 'Publishing…' : 'Publish permission'}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
