import { useEffect, useMemo, useRef, useState } from 'react'
import { HiOutlineArrowPath, HiOutlineDocumentText, HiOutlineSparkles } from 'react-icons/hi2'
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

const EMPTY = {
  title: '', client: '', engagement: '', reference: '',
  periodFrom: '', periodTo: '', classification: 'Confidential',
  preparedBy: '', reviewedBy: '', approvedBy: '',
  summary: '', scope: '', methodology: '', recommendations: '', conclusion: '',
  cases: [],
}

const TEXT_FIELDS = [
  ['summary', 'Executive summary', 'A short overview a client can read in a minute: what happened, what you did, and how it ended.'],
  ['scope', 'Scope', 'What was monitored, for which period, and which assets were in scope.'],
  ['methodology', 'Methodology', 'How you triaged, which intel sources you checked, how severity was decided.'],
  ['recommendations', 'Recommendations', 'What the client should do next. One per line works well.'],
  ['conclusion', 'Conclusion', 'One or two lines to close the report.'],
]

/** Report ke liye kaun kaun se text fields bhare hue hain (progress dikhane ke liye) */
const filled = (form) => TEXT_FIELDS.filter(([key]) => form[key]?.trim()).length

/**
 * Cases page ka "Generate report":
 * chune hue cases se fields khud bhar jaate hain, analyst behtar kar sakta hai,
 * phir PDF / Word / CSV download (file seedha client ko jaati hai — save nahi hoti).
 */
export function GenerateReportDrawer({ open, onClose, caseIds }) {
  const { user } = useAuth()
  const { addToast } = useToast()
  const [form, setForm] = useState(EMPTY)
  const [draft, setDraft] = useState(null) // server ki shuruaati values
  const [formats, setFormats] = useState(FORMATS.map((f) => f.value))
  const [classifications, setClassifications] = useState(['Confidential', 'Internal', 'Client confidential', 'Public', 'Restricted'])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(null) // jo format ban raha hai
  const [error, setError] = useState(null)
  const [allOpen, setAllOpen] = useState(false)
  const [openCases, setOpenCases] = useState(() => new Set())
  const requestRef = useRef(0)

  // Drawer khulte hi server se draft (case ki asli values) mangwao
  useEffect(() => {
    if (!open) return undefined
    const controller = new AbortController()
    const seq = ++requestRef.current
    setLoading(true)
    setError(null)
    reportsApi
      .formats(controller.signal)
      .then((res) => {
        if (res?.formats?.length) setFormats(res.formats)
        if (res?.classifications?.length) setClassifications(res.classifications)
      })
      .catch(() => {})
    reportsApi
      .draft(caseIds)
      .then((res) => {
        if (seq !== requestRef.current) return
        setDraft(res.draft)
        setForm({
          ...EMPTY,
          ...res.draft,
          preparedBy: res.draft.preparedBy || user?.name || '',
          // Har case ka text khali ho to "write it" state; bhara ho to band section
          cases: res.draft.cases.map((c) => ({ ticketCode: c.ticketCode })),
        })
        if (res.missing) addToast(`${res.missing} of the selected cases could not be found and were left out.`, 'error')
      })
      .catch((err) => !err?.isAbort && setError(err))
      .finally(() => seq === requestRef.current && setLoading(false))
    return () => controller.abort()
    // caseIds array har render par naya hota hai: usay join kar ke depend karte hain
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, caseIds.join(','), user?.name, addToast])

  const cases = draft?.cases || []
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const setCase = (code, key, value) =>
    setForm((f) => ({
      ...f,
      cases: f.cases.map((c) => (c.ticketCode === code ? { ...c, [key]: value } : c)),
    }))
  const caseValue = (code, key) => form.cases.find((c) => c.ticketCode === code)?.[key]
  // undefined = case wali value dikhao (aur wohi report mein jayegi)
  const editedCase = (code, key) => {
    const value = caseValue(code, key)
    return typeof value === 'string' ? value : undefined
  }
  // Format dropdown: kis format tak download karna hai
  const [picked, setPicked] = useState(() => new Set(FORMATS.map((f) => f.value)))

  const missing = useMemo(
    () => TEXT_FIELDS.filter(([key]) => !form[key]?.trim()).map(([, label]) => label),
    [form]
  )

  const rebuild = async () => {
    setLoading(true)
    try {
      const res = await reportsApi.draft(caseIds)
      setDraft(res.draft)
      setForm((f) => ({
        ...f,
        periodFrom: res.draft.periodFrom,
        periodTo: res.draft.periodTo,
        cases: res.draft.cases.map((c) => ({ ticketCode: c.ticketCode })),
        // likha hua text na khoye
        ...Object.fromEntries(TEXT_FIELDS.filter(([k]) => f[k]?.trim()).map(([k]) => [k, f[k]])),
      }))
      addToast('Case fields refreshed from the latest case data.', 'success')
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  const download = async (formatToUse) => {
    setBusy(formatToUse)
    try {
      const payload = { ...form, cases: cases.map((c) => ({ ticketCode: c.ticketCode, ...(form.cases.find((x) => x.ticketCode === c.ticketCode) || {}) })) }
      const { blob, filename } = await reportsApi.export(payload, formatToUse)
      downloadBlob(blob, filename || `sira-client-report.${formatToUse}`)
      addToast(`Report downloaded (${FORMATS.find((f) => f.value === formatToUse)?.label}).`, 'success')
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setBusy(null)
    }
  }

  const downloadAll = async () => {
    const chosen = formats.filter((f) => picked.has(f))
    for (const formatToUse of chosen.length ? chosen : ['pdf']) {
      // eslint-disable-next-line no-await-in-loop
      await download(formatToUse)
    }
  }

  const blocked = !form.title.trim() || !cases.length || loading

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="lg"
      title="Generate client report"
      description={cases.length ? `${cases.length} case${cases.length === 1 ? '' : 's'} selected. Everything below is editable.` : 'Loading the selected cases…'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button icon={HiOutlineArrowPath} onClick={rebuild} disabled={loading || Boolean(busy)}>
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
          <Button size="sm" className="mt-3" onClick={rebuild}>
            Try again
          </Button>
        </div>
      ) : loading && !draft ? (
        <p className="text-[13px] text-ink-faint">Reading the selected cases…</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12.5px] text-ink-muted">
              {filled(form)} of {TEXT_FIELDS.length} written sections filled
              {missing.length ? ` · still empty: ${missing.join(', ')}` : ' · every section has text'}
            </p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAllOpen((o) => !o)}>
              {allOpen ? 'Collapse all sections' : 'Expand all sections'}
            </button>
          </div>

          {/* 1. Cover */}
          <Section key={`cover-${allOpen}`} title="1. Cover and client details" defaultOpen={allOpen || true}>
            <Field label="Report title" required>
              {(p) => <Input {...p} value={form.title} onChange={set('title')} maxLength={160} placeholder="Security incident report" data-autofocus />}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Client" hint="Shown on the cover and in the letterhead line.">
                {(p) => <Input {...p} value={form.client} onChange={set('client')} maxLength={120} placeholder="Northwind Traders (Pvt) Ltd" />}
              </Field>
              <Field label="Engagement" hint="The contract or service this report belongs to.">
                {(p) => <Input {...p} value={form.engagement} onChange={set('engagement')} maxLength={160} placeholder="Managed SOC retainer, quarter 4" />}
              </Field>
              <Field label="Reference number" hint="Your own reference, printed in the footer line.">
                {(p) => <Input {...p} value={form.reference} onChange={set('reference')} maxLength={80} placeholder="SIRA-2026-Q4-014" />}
              </Field>
              <Field label="Classification">
                {(p) => <Select {...p} value={form.classification} onChange={set('classification')} options={classifications} />}
              </Field>
              <Field label="Reporting period from">
                {(p) => <Input {...p} type="date" value={form.periodFrom} onChange={set('periodFrom')} />}
              </Field>
              <Field label="Reporting period to">
                {(p) => <Input {...p} type="date" value={form.periodTo} onChange={set('periodTo')} />}
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Prepared by">{(p) => <Input {...p} value={form.preparedBy} onChange={set('preparedBy')} maxLength={80} />}</Field>
              <Field label="Reviewed by">{(p) => <Input {...p} value={form.reviewedBy} onChange={set('reviewedBy')} maxLength={80} placeholder="Optional" />}</Field>
              <Field label="Approved by">{(p) => <Input {...p} value={form.approvedBy} onChange={set('approvedBy')} maxLength={80} placeholder="Optional" />}</Field>
            </div>
          </Section>

          {/* 2. Written sections */}
          <Section key={`body-${allOpen}`} title="2. Executive summary, scope and recommendations" defaultOpen={allOpen}>
            <p className="text-[12.5px] text-ink-faint">
              These three carry the report. Nothing is written for you here — an empty box is simply left out of the document.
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
                    placeholder={
                      key === 'summary'
                        ? 'Over the reporting period the SOC investigated…'
                        : key === 'scope'
                          ? 'SIRA monitored 41 Windows servers, 14 Linux servers and 220 endpoints…'
                          : key === 'methodology'
                            ? 'Alerts were triaged against internal playbooks. Indicators were checked against VirusTotal and AbuseIPDB…'
                            : key === 'recommendations'
                              ? '1. Move Linux service accounts to key-only SSH.\n2. Run a short phishing-awareness note for payroll staff.'
                              : 'No client data was exfiltrated in any of these cases.'
                    }
                  />
                )}
              </Field>
            ))}
          </Section>

          {/* 3. Per-case findings */}
          <Section key={`cases-${allOpen}`} title={`3. Case findings (${cases.length})`} defaultOpen={allOpen}>
            <p className="text-[12.5px] text-ink-faint">
              Each case starts from what is already on the case. Edit it here if the client needs plainer words — the case itself is not changed.
            </p>
            {cases.map((c) => {
              const openCase = openCases.has(c.ticketCode)
              return (
                <div key={c.ticketCode} className="overflow-hidden rounded-lg border border-line">
                  <button
                    type="button"
                    className="flex w-full flex-wrap items-center gap-2 bg-tile px-3 py-2.5 text-left hover:bg-raised"
                    aria-expanded={openCase}
                    onClick={() =>
                      setOpenCases((prev) => {
                        const next = new Set(prev)
                        next.has(c.ticketCode) ? next.delete(c.ticketCode) : next.add(c.ticketCode)
                        return next
                      })
                    }
                  >
                    <span className="font-mono text-[12px] text-ink-faint">{c.ticketCode}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{c.title}</span>
                    <SeverityBadge value={c.severity} />
                    <Badge tone="var(--color-ink-faint)">{c.stage}</Badge>
                    <span className="text-[12px] text-ink-faint">{openCase ? 'Hide' : 'Edit text'}</span>
                  </button>
                  {openCase && (
                    <div className="space-y-4 p-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <p className="text-[12px] text-ink-faint">Category</p>
                          <p className="text-[13px]">{c.category}</p>
                        </div>
                        <div>
                          <p className="text-[12px] text-ink-faint">Status · opened</p>
                          <p className="text-[13px]">
                            {c.status} · {formatDate(c.createdAt)}
                          </p>
                        </div>
                      </div>
                      {[
                        ['description', 'What happened'],
                        ['analysisSummary', 'Analysis'],
                        ['remediation', 'Remediation'],
                        ['implementedRemediation', 'Implemented'],
                      ].map(([key, label]) => {
                        const value = editedCase(c.ticketCode, key)
                        return (
                          <Field key={key} label={label} hint={value === undefined ? 'Taken from the case as it stands.' : 'Edited for this report only.'}>
                            {(p) => (
                              <Textarea
                                {...p}
                                value={value === undefined ? c[key] || '' : value}
                                onChange={(e) => setCase(c.ticketCode, key, e.target.value)}
                                rows={key === 'description' ? 3 : 3}
                                maxLength={10000}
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
              {formats.map((f) => {
                const meta = FORMATS.find((x) => x.value === f)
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
                      <span className="block text-[13px] font-medium">{meta?.label || f.toUpperCase()}</span>
                      <span className="block text-[11.5px] text-ink-faint">{meta?.hint}</span>
                    </span>
                  </label>
                )
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {formats.filter((f) => picked.has(f)).map((f) => (
                <Button key={f} size="sm" onClick={() => download(f)} loading={busy === f} disabled={blocked || Boolean(busy)}>
                  Download {FORMATS.find((x) => x.value === f)?.label || f.toUpperCase()}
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
