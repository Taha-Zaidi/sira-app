import { useEffect, useMemo, useRef, useState } from 'react'
import { HiChevronDown, HiChevronUp, HiOutlineArrowPath, HiOutlineDocumentText, HiOutlineSparkles } from 'react-icons/hi2'
import { reportsApi } from '../../api/endpoints'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { cn } from '../../utils/cn'
import { downloadBlob, formatDate } from '../../utils/format'
import { Badge, Button, Drawer, Field, Input, Section, Select, SeverityBadge, Textarea } from '../ui'

const FORMATS = [
  { value: 'pdf', label: 'PDF', hint: 'SIRA letterhead, ready to send' },
  { value: 'docx', label: 'Word', hint: 'Client can edit it' },
  { value: 'csv', label: 'CSV', hint: 'Case table for a spreadsheet' },
]
const FORMAT_KEYS = FORMATS.map((f) => f.value)
const DEFAULT_CLASSIFICATIONS = ['Confidential', 'Internal', 'Client confidential', 'Public', 'Restricted']
const MAX_REPORT_CASES = 50

const EMPTY = {
  title: '', client: '', preparedFor: '', engagement: '', reference: '', reportDate: '',
  periodFrom: '', periodTo: '', classification: 'Confidential',
  preparedBy: '', contact: '', reviewedBy: '', approvedBy: '',
  summary: '', scope: '', methodology: '', recommendations: '', conclusion: '',
  // Report ki tarteeb mein: { ticketCode, include, ...edited text }
  cases: [],
}

const TEXT_FIELDS = [
  ['summary', 'Executive summary', 'A short overview a client can read in a minute: what happened, what you did, and how it ended.'],
  ['scope', 'Scope', 'What was monitored, for which period, and which assets were in scope.'],
  ['methodology', 'Methodology', 'How you triaged, which intel sources you checked, how severity was decided.'],
  ['recommendations', 'Recommendations', 'What the client should do next. One per line works well.'],
  ['conclusion', 'Conclusion', 'One or two lines to close the report.'],
]

const PLACEHOLDERS = {
  summary: 'Over the reporting period the SOC investigated…',
  scope: 'SIRA monitored 41 Windows servers, 14 Linux servers and 220 endpoints…',
  methodology: 'Alerts were triaged against internal playbooks. Indicators were checked against VirusTotal and AbuseIPDB…',
  recommendations: '1. Move Linux service accounts to key-only SSH.\n2. Run a short phishing-awareness note for payroll staff.',
  conclusion: 'No client data was exfiltrated in any of these cases.',
}

// [key, label, rows]
const CASE_TEXT = [
  ['description', 'What happened', 3],
  ['analysisSummary', 'Analysis', 3],
  ['impact', 'Impact', 2],
  ['remediation', 'Recommendation / remediation', 3],
  ['implementedRemediation', 'Actions taken', 3],
]

/** Report ke liye kaun kaun se text fields bhare hue hain (progress dikhane ke liye) */
const filled = (form) => TEXT_FIELDS.filter(([key]) => form[key]?.trim()).length

// Edits browser mein: same cases dobara chunne par wahi form wapas aata hai
const storageKey = (ids) => `sira:client-report:${[...ids].sort().join(',')}`
const loadSaved = (key) => {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/** Server ke draft se form; pehle se save / likha hua ho to us ki values upar */
function formFromDraft(draft, user, saved) {
  const base = {
    ...EMPTY,
    ...draft,
    preparedBy: draft.preparedBy || user?.name || '',
    contact: draft.contact || user?.email || '',
    cases: draft.cases.map((c) => ({ ticketCode: c.ticketCode, include: true })),
  }
  if (!saved || typeof saved !== 'object') return base
  const codes = new Set(draft.cases.map((c) => c.ticketCode))
  // Save ki hui tarteeb rakho (sirf woh cases jo abhi bhi draft mein hain); naye cases aakhir mein
  const savedCases = (Array.isArray(saved.cases) ? saved.cases : []).filter((c) => codes.has(c?.ticketCode))
  const seen = new Set(savedCases.map((c) => c.ticketCode))
  const cases = [...savedCases, ...base.cases.filter((c) => !seen.has(c.ticketCode))]
  const fields = Object.fromEntries(
    Object.keys(EMPTY)
      .filter((k) => k !== 'cases' && typeof saved[k] === 'string')
      .map((k) => [k, saved[k]])
  )
  return { ...base, ...fields, cases }
}

/**
 * Cases page ka "Generate report":
 * chune hue cases se fields khud bhar jaate hain, analyst behtar kar sakta hai,
 * cases ko nikal / upar-neeche kar sakta hai, phir PDF / Word / CSV download.
 * Edits browser (localStorage) mein save rehti hain — server par kuch save nahi hota.
 */
export function GenerateReportDrawer({ open, onClose, caseIds }) {
  const { user } = useAuth()
  const { addToast } = useToast()
  const [form, setForm] = useState(EMPTY)
  const [draft, setDraft] = useState(null) // server ki shuruaati values
  const [classifications, setClassifications] = useState(DEFAULT_CLASSIFICATIONS)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(null) // jo format ban raha hai
  const [error, setError] = useState(null)
  const [allOpen, setAllOpen] = useState(false)
  const [openCases, setOpenCases] = useState(() => new Set())
  const [picked, setPicked] = useState(() => new Set(FORMAT_KEYS))
  const [ready, setReady] = useState(false) // form draft se bhar gaya (tab se save karna shuru)
  const requestRef = useRef(0)
  const idsKey = caseIds.join(',')
  const saveKey = useMemo(() => storageKey(idsKey ? idsKey.split(',') : []), [idsKey])
  const tooMany = caseIds.length > MAX_REPORT_CASES

  // keepEdits: true = abhi ka form rakho (Refresh); false = browser mein save kiya hua (ya khaali)
  const load = async ({ keepEdits }) => {
    const seq = ++requestRef.current
    setLoading(true)
    setError(null)
    try {
      const res = await reportsApi.draft(caseIds)
      if (seq !== requestRef.current) return false
      setDraft(res.draft)
      if (res?.classifications?.length) setClassifications(res.classifications)
      setForm((current) => formFromDraft(res.draft, user, keepEdits ? current : loadSaved(saveKey)))
      setReady(true)
      if (res.missing) addToast(`${res.missing} of the selected cases could not be found and were left out.`, 'error')
      return true
    } catch (err) {
      if (seq === requestRef.current && !err?.isAbort) setError(err)
      return false
    } finally {
      if (seq === requestRef.current) setLoading(false)
    }
  }

  // Drawer khulte hi server se draft (case ki asli values) mangwao
  useEffect(() => {
    if (!open) return undefined
    setReady(false)
    setDraft(null)
    setOpenCases(new Set())
    if (tooMany) {
      setError(new Error(`A report can cover at most ${MAX_REPORT_CASES} cases. Select fewer cases and try again.`))
      return undefined
    }
    load({ keepEdits: false })
    return () => {
      requestRef.current += 1 // band hone par purani request ka jawab ignore
    }
    // caseIds array har render par naya hota hai: usay join kar ke depend karte hain
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, idsKey])

  // Har badlaav browser mein save (same cases dobara kholne par wapas mil jaye)
  useEffect(() => {
    if (!open || !ready) return
    try {
      localStorage.setItem(saveKey, JSON.stringify(form))
    } catch {
      /* storage full / band: koi baat nahi */
    }
  }, [form, open, ready, saveKey])

  const byCode = useMemo(() => new Map((draft?.cases || []).map((c) => [c.ticketCode, c])), [draft])
  const ordered = form.cases.filter((c) => byCode.has(c.ticketCode))
  const included = ordered.filter((c) => c.include !== false)

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const setCase = (code, key, value) =>
    setForm((f) => ({
      ...f,
      cases: f.cases.map((c) => (c.ticketCode === code ? { ...c, [key]: value } : c)),
    }))
  // Dikhne wali list mein ek jagah upar / neeche
  const moveCase = (code, delta) =>
    setForm((f) => {
      const visible = f.cases.filter((c) => byCode.has(c.ticketCode))
      const from = visible.findIndex((c) => c.ticketCode === code)
      const to = from + delta
      if (from < 0 || to < 0 || to >= visible.length) return f
      ;[visible[from], visible[to]] = [visible[to], visible[from]]
      return { ...f, cases: visible }
    })

  const missing = useMemo(
    () => TEXT_FIELDS.filter(([key]) => !form[key]?.trim()).map(([, label]) => label),
    [form]
  )

  const rebuild = async () => {
    const okay = await load({ keepEdits: true })
    if (okay) addToast('Case details refreshed from the latest case data. Your edits were kept.', 'success')
  }

  const resetEdits = async () => {
    try {
      localStorage.removeItem(saveKey)
    } catch {
      /* ignore */
    }
    const okay = await load({ keepEdits: false })
    if (okay) addToast('Report reset to the values from the cases.', 'success')
  }

  const download = async (formatToUse) => {
    setBusy(formatToUse)
    try {
      const { blob, filename } = await reportsApi.export({ ...form, cases: included }, formatToUse)
      downloadBlob(blob, filename || `sira-client-report.${formatToUse}`)
      addToast(`Report downloaded (${FORMATS.find((f) => f.value === formatToUse)?.label || formatToUse}).`, 'success')
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setBusy(null)
    }
  }

  const downloadAll = async () => {
    const chosen = FORMAT_KEYS.filter((f) => picked.has(f))
    for (const formatToUse of chosen.length ? chosen : ['pdf']) {
      // eslint-disable-next-line no-await-in-loop
      await download(formatToUse)
    }
  }

  const blockReason = !draft
    ? null
    : !form.title.trim()
      ? 'Give the report a title.'
      : !form.client.trim()
        ? 'Enter the client name.'
        : !included.length
          ? 'Include at least one case.'
          : null
  const blocked = !draft || Boolean(blockReason) || loading

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="lg"
      title="Generate client report"
      description={
        ordered.length
          ? `${included.length} of ${ordered.length} case${ordered.length === 1 ? '' : 's'} in the report. Everything below is editable and saved in this browser.`
          : tooMany
            ? `${caseIds.length} cases selected.`
            : 'Loading the selected cases…'
      }
      footer={
        <>
          {blockReason && !loading && <p className="mr-auto self-center text-[12.5px] text-sev-critical">{blockReason}</p>}
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button icon={HiOutlineArrowPath} onClick={rebuild} disabled={loading || Boolean(busy) || !draft}>
            Refresh from cases
          </Button>
          <Button variant="secondary" icon={HiOutlineSparkles} onClick={downloadAll} disabled={blocked || Boolean(busy)}>
            {picked.size > 1 ? `Download all (${picked.size})` : 'Download all'}
          </Button>
          <Button variant="primary" icon={HiOutlineDocumentText} onClick={() => download('pdf')} loading={busy === 'pdf'} disabled={blocked || Boolean(busy && busy !== 'pdf')}>
            Download PDF
          </Button>
        </>
      }
    >
      {error ? (
        <div className="panel border-sev-critical/40 p-4">
          <p className="text-[13px] text-ink">{error.message}</p>
          {!tooMany && (
            <Button size="sm" className="mt-3" onClick={() => load({ keepEdits: false })}>
              Try again
            </Button>
          )}
        </div>
      ) : !draft ? (
        <p className="text-[13px] text-ink-faint">Reading the selected cases…</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12.5px] text-ink-muted">
              {filled(form)} of {TEXT_FIELDS.length} written sections filled
              {missing.length ? ` · still empty: ${missing.join(', ')}` : ' · every section has text'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetEdits} disabled={loading}>
                Reset edits
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAllOpen((o) => !o)}>
                {allOpen ? 'Collapse all sections' : 'Expand all sections'}
              </button>
            </div>
          </div>

          {/* 1. Cover */}
          <Section key={`cover-${allOpen}`} title="1. Cover and client details" defaultOpen>
            <Field label="Report title" required>
              {(p) => <Input {...p} value={form.title} onChange={set('title')} maxLength={160} placeholder="Security incident report" data-autofocus />}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Client" required hint="Shown on the cover and in the letterhead line.">
                {(p) => <Input {...p} value={form.client} onChange={set('client')} maxLength={120} placeholder="Northwind Traders (Pvt) Ltd" />}
              </Field>
              <Field label="Prepared for" hint="Person or team at the client, for example the CISO.">
                {(p) => <Input {...p} value={form.preparedFor} onChange={set('preparedFor')} maxLength={120} placeholder="Head of IT Security" />}
              </Field>
              <Field label="Engagement" hint="The contract or service this report belongs to.">
                {(p) => <Input {...p} value={form.engagement} onChange={set('engagement')} maxLength={160} placeholder="Managed SOC retainer, quarter 4" />}
              </Field>
              <Field label="Reference number" hint="Filled in for you. Printed on the cover.">
                {(p) => <Input {...p} value={form.reference} onChange={set('reference')} maxLength={80} placeholder="SIRA-RPT-20261209-AB12" />}
              </Field>
              <Field label="Classification">
                {(p) => <Select {...p} value={form.classification} onChange={set('classification')} options={classifications} />}
              </Field>
              <Field label="Report date">
                {(p) => <Input {...p} type="date" value={form.reportDate} onChange={set('reportDate')} />}
              </Field>
              <Field label="Reporting period from">
                {(p) => <Input {...p} type="date" value={form.periodFrom} onChange={set('periodFrom')} />}
              </Field>
              <Field label="Reporting period to">
                {(p) => <Input {...p} type="date" value={form.periodTo} onChange={set('periodTo')} />}
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Prepared by">{(p) => <Input {...p} value={form.preparedBy} onChange={set('preparedBy')} maxLength={80} />}</Field>
              <Field label="Contact" hint="Email or phone the client can reach you on.">
                {(p) => <Input {...p} value={form.contact} onChange={set('contact')} maxLength={120} placeholder="soc@sira.example" />}
              </Field>
              <Field label="Reviewed by">{(p) => <Input {...p} value={form.reviewedBy} onChange={set('reviewedBy')} maxLength={80} placeholder="Optional" />}</Field>
              <Field label="Approved by">{(p) => <Input {...p} value={form.approvedBy} onChange={set('approvedBy')} maxLength={80} placeholder="Optional" />}</Field>
            </div>
          </Section>

          {/* 2. Written sections */}
          <Section key={`body-${allOpen}`} title="2. Executive summary, scope and recommendations" defaultOpen={allOpen}>
            <p className="text-[12.5px] text-ink-faint">
              These are filled in from the selected cases. Rewrite them in your own words; an empty box is left out of the document.
            </p>
            {TEXT_FIELDS.map(([key, label, hint]) => (
              <Field key={key} label={label} hint={hint}>
                {(p) => (
                  <Textarea
                    {...p}
                    value={form[key]}
                    onChange={set(key)}
                    rows={key === 'summary' ? 6 : 4}
                    maxLength={8000}
                    placeholder={PLACEHOLDERS[key]}
                  />
                )}
              </Field>
            ))}
          </Section>

          {/* 3. Per-case findings */}
          <Section key={`cases-${allOpen}`} title={`3. Case findings (${included.length} of ${ordered.length})`} defaultOpen={allOpen}>
            <p className="text-[12.5px] text-ink-faint">
              Untick a case to leave it out, and use the arrows to change the order. Edits here are for this report only — the case itself is not changed.
            </p>
            {ordered.map((entry, index) => {
              const c = byCode.get(entry.ticketCode)
              const code = c.ticketCode
              const isIncluded = entry.include !== false
              const openCase = openCases.has(code)
              return (
                <div key={code} className={cn('overflow-hidden rounded-lg border border-line', !isIncluded && 'opacity-60')}>
                  <div className="flex flex-wrap items-center gap-2 bg-tile px-3 py-2">
                    <input
                      type="checkbox"
                      className="accent-[var(--color-brand)]"
                      checked={isIncluded}
                      onChange={(e) => setCase(code, 'include', e.target.checked)}
                      aria-label={`Include ${code} in the report`}
                    />
                    <span className="font-mono text-[12px] text-ink-faint">{code}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{c.title}</span>
                    <SeverityBadge value={c.severity} />
                    <Badge tone="var(--color-ink-faint)">{c.stage}</Badge>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      onClick={() => moveCase(code, -1)}
                      disabled={index === 0}
                      aria-label={`Move ${code} up`}
                    >
                      <HiChevronUp aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      onClick={() => moveCase(code, 1)}
                      disabled={index === ordered.length - 1}
                      aria-label={`Move ${code} down`}
                    >
                      <HiChevronDown aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      aria-expanded={openCase}
                      onClick={() =>
                        setOpenCases((prev) => {
                          const next = new Set(prev)
                          next.has(code) ? next.delete(code) : next.add(code)
                          return next
                        })
                      }
                    >
                      {openCase ? 'Hide' : 'Edit text'}
                    </button>
                  </div>
                  {openCase && (
                    <div className="space-y-4 p-3">
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <p className="text-[12px] text-ink-faint">Category</p>
                          <p className="text-[13px]">{c.category}</p>
                        </div>
                        <div>
                          <p className="text-[12px] text-ink-faint">Assigned to</p>
                          <p className="text-[13px]">{c.assignee}</p>
                        </div>
                        <div>
                          <p className="text-[12px] text-ink-faint">Status · opened</p>
                          <p className="text-[13px]">
                            {c.status} · {formatDate(c.createdAt)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[12px] text-ink-faint">Alerts</p>
                          <p className="text-[13px]">{c.alertCount}</p>
                        </div>
                        <div className="sm:col-span-2">
                          <p className="text-[12px] text-ink-faint">Source IPs</p>
                          <p className="break-all font-mono text-[12.5px]">{c.sourceIps?.length ? c.sourceIps.join(', ') : '—'}</p>
                        </div>
                      </div>
                      {CASE_TEXT.map(([key, label, rows]) => {
                        const edited = typeof entry[key] === 'string'
                        return (
                          <Field
                            key={key}
                            label={label}
                            hint={edited ? 'Edited for this report only.' : key === 'impact' ? 'What this meant for the client. Optional.' : 'Taken from the case as it stands.'}
                          >
                            {(p) => (
                              <Textarea
                                {...p}
                                value={edited ? entry[key] : c[key] || ''}
                                onChange={(e) => setCase(code, key, e.target.value)}
                                rows={rows}
                                maxLength={key === 'impact' ? 4000 : 10000}
                                placeholder="Leave empty to leave this out of the report."
                              />
                            )}
                          </Field>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </Section>

          <div className="rounded-lg border border-line bg-tile p-3">
            <p className="text-[12.5px] font-medium">Download</p>
            <p className="mt-0.5 text-[12px] text-ink-faint">
              Nothing is stored on the server: the file is built from what you see here and downloaded straight away.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {FORMATS.map((meta) => {
                const f = meta.value
                const on = picked.has(f)
                return (
                  <label
                    key={f}
                    className={cn(
                      'flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition-colors',
                      on ? 'border-brand/50 bg-brand-soft/40' : 'border-line hover:bg-raised'
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-[var(--color-brand)]"
                      checked={on}
                      onChange={() =>
                        setPicked((prev) => {
                          const next = new Set(prev)
                          next.has(f) ? next.delete(f) : next.add(f)
                          return next
                        })
                      }
                    />
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium">{meta.label}</span>
                      <span className="block text-[11.5px] text-ink-faint">{meta.hint}</span>
                    </span>
                  </label>
                )
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {FORMATS.filter((f) => picked.has(f.value)).map((f) => (
                <Button key={f.value} size="sm" onClick={() => download(f.value)} loading={busy === f.value} disabled={blocked || Boolean(busy)}>
                  Download {f.label}
                </Button>
              ))}
              {!picked.size && <p className="text-[12.5px] text-ink-faint">Tick a format above.</p>}
            </div>
          </div>
        </div>
      )}
    </Drawer>
  )
}
