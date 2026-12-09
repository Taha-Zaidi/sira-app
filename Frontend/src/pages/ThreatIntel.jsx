import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { HiOutlineMagnifyingGlass, HiOutlineArrowTopRightOnSquare, HiOutlineShieldCheck } from 'react-icons/hi2'
import { intelApi } from '../api/endpoints'
import { useApi } from '../hooks/useApi'
import { useCaseList } from '../hooks/useCaseList'
import { useAssignableUsers } from '../hooks/useUsers'
import { useToast } from '../context/ToastContext'
import { SEVERITIES, VERDICT_TONE } from '../constant/options'
import { formatDateTime, formatNumber } from '../utils/format'
import { CaseFilters } from '../components/cases/CaseFilters'
import { CaseTable } from '../components/cases/CaseTable'
import { useCaseActions } from '../components/cases/useCaseActions'
import { Badge, Button, DetailList, Field, Modal, PageHeader, Panel, Select, Textarea, VerdictBadge } from '../components/ui'

const TYPE_LABEL = { ip: 'IP address', domain: 'Domain', url: 'URL', hash: 'File hash' }

// VirusTotal engines ka hissa: malicious / suspicious / harmless / undetected
function EngineBar({ vt }) {
  const parts = [
    { k: 'malicious', label: 'Malicious', color: VERDICT_TONE.malicious },
    { k: 'suspicious', label: 'Suspicious', color: VERDICT_TONE.suspicious },
    { k: 'clean', label: 'Clean', color: 'var(--color-ok)' },
    { k: 'undetected', label: 'Undetected', color: 'var(--color-raised)' },
  ]
  const total = vt.totalEngines || parts.reduce((s, p) => s + (vt[p.k] || 0), 0) || 1
  return (
    <div>
      <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-raised" role="img" aria-label={parts.map((p) => `${p.label} ${vt[p.k] || 0}`).join(', ')}>
        {parts.map((p) => (vt[p.k] ? <span key={p.k} style={{ flexGrow: vt[p.k], background: p.color }} /> : null))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-muted">
        {parts.map((p) => (
          <span key={p.k} className="inline-flex items-center gap-1.5">
            <span className="dot" style={{ background: p.color }} aria-hidden />
            {p.label} <span className="text-ink tabular">{vt[p.k] || 0}</span>
          </span>
        ))}
        <span className="text-ink-faint">of {total} engines</span>
      </div>
    </div>
  )
}

function CreateIntelCase({ result, onClose }) {
  const { users, canAssign } = useAssignableUsers()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const suggested = { malicious: 'High', suspicious: 'Medium' }[result.verdict] || 'Low'
  const [form, setForm] = useState({ severity: suggested, assignedTo: '', note: '' })
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    setSaving(true)
    try {
      const { ticket } = await intelApi.createTicket({
        indicator: result.value,
        severity: form.severity,
        assignedTo: form.assignedTo || undefined,
        note: form.note.trim() || undefined,
      })
      addToast(`Case ${ticket.ticketCode} created`, 'success')
      navigate(`/dashboard/cases/${ticket._id}`)
    } catch (err) {
      addToast(err.message, 'error')
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Create threat intel case"
      description={result.value}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit} loading={saving}>
            Create case
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Severity" hint={`Suggested: ${suggested}`}>
            {(p) => <Select {...p} value={form.severity} onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))} options={SEVERITIES} />}
          </Field>
          {canAssign && (
            <Field label="Assign to">
              {(p) => (
                <Select {...p} value={form.assignedTo} onChange={(e) => setForm((f) => ({ ...f, assignedTo: e.target.value }))} placeholder="Unassigned" options={users.map((u) => ({ value: u._id, label: u.name }))} />
              )}
            </Field>
          )}
        </div>
        <Field label="Note" hint="Where did you see this indicator?">
          {(p) => <Textarea {...p} rows={3} maxLength={2000} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />}
        </Field>
      </div>
    </Modal>
  )
}

function LookupResult({ r, onCreate }) {
  const vt = r.virustotal
  const ab = r.abuseipdb
  return (
    <div className="mt-4 overflow-hidden rounded-lg border border-line" style={{ borderTop: `3px solid ${VERDICT_TONE[r.verdict] || VERDICT_TONE.unknown}` }}>
      <div className="flex flex-wrap items-start justify-between gap-3 bg-tile px-4 py-3">
        <div className="min-w-0">
          <p className="text-[12px] text-ink-faint">{TYPE_LABEL[r.type]}</p>
          <p className="break-all font-mono text-[15px] text-ink">{r.value}</p>
        </div>
        <div className="flex items-center gap-2">
          <VerdictBadge value={r.verdict} />
          {r.cached && <Badge>Cached</Badge>}
        </div>
      </div>
      <div className="space-y-5 p-4">
        {vt ? (
          <div>
            <p className="mb-2 text-[13px] font-medium">VirusTotal</p>
            <EngineBar vt={vt} />
          </div>
        ) : (
          r.providerErrors?.virustotal === 'not_found' && <p className="text-[13px] text-ink-muted">VirusTotal has never seen this indicator.</p>
        )}
        {ab && (
          <div>
            <p className="mb-2 text-[13px] font-medium">AbuseIPDB</p>
            <div className="flex items-center gap-3">
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-raised">
                <div className="h-full rounded-full" style={{ width: `${ab.score}%`, background: ab.score >= 75 ? VERDICT_TONE.malicious : ab.score >= 25 ? VERDICT_TONE.suspicious : 'var(--color-ok)' }} />
              </div>
              <span className="text-[13px] tabular">{ab.score}/100</span>
            </div>
          </div>
        )}
        <DetailList
          items={[
            (vt?.country || ab?.countryCode) && { label: 'Country', value: vt?.country || ab?.countryCode },
            (vt?.asOwner || ab?.isp) && { label: 'Network', value: vt?.asOwner || ab?.isp },
            ab && { label: 'Abuse reports', value: `${formatNumber(ab.totalReports)} from ${formatNumber(ab.distinctUsers)} users` },
            vt?.reputation !== undefined && vt && { label: 'VirusTotal reputation', value: vt.reputation },
            ab?.isTor && { label: 'Tor exit node', value: 'Yes' },
            { label: 'Checked', value: formatDateTime(r.checkedAt) },
          ]}
        />
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          {r.existingTicket ? (
            <Link to={`/dashboard/cases/${r.existingTicket._id}`} className="btn btn-secondary">
              Open case {r.existingTicket.ticketCode}
            </Link>
          ) : (
            <Button variant="primary" onClick={onCreate}>
              Create case
            </Button>
          )}
          {r.vtLink && (
            <a href={r.vtLink} target="_blank" rel="noreferrer noopener" className="btn btn-ghost">
              <HiOutlineArrowTopRightOnSquare aria-hidden /> Open on VirusTotal
            </a>
          )}
        </div>
      </div>
    </div>
  )
}

export default function ThreatIntel() {
  const status = useApi((signal) => intelApi.status(signal), [])
  const list = useCaseList({ source: 'threat_intel' })
  const actions = useCaseActions(list.reload)
  const [indicator, setIndicator] = useState('')
  const [result, setResult] = useState(null)
  const [lookupError, setLookupError] = useState('')
  const [checking, setChecking] = useState(false)
  const [creating, setCreating] = useState(false)

  const s = status.data
  const configured = s?.enabled

  const lookup = async (e, refresh = false) => {
    e?.preventDefault()
    if (!indicator.trim()) return setLookupError('Enter an IP address, domain, URL or file hash.')
    setChecking(true)
    setLookupError('')
    try {
      setResult(await intelApi.lookup(indicator.trim(), refresh))
    } catch (err) {
      setResult(null)
      setLookupError(err.message)
    } finally {
      setChecking(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Threat intelligence"
        description="Check an indicator against VirusTotal and AbuseIPDB, then open a case if it is a threat."
        actions={
          s && (
            <div className="flex gap-2 text-[12.5px]">
              <Badge tone="var(--color-brand)">{formatNumber(s.tickets?.open)} open</Badge>
              <Badge>{formatNumber(s.tickets?.total)} total cases</Badge>
            </div>
          )
        }
      />

      <div className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Panel title="Look up an indicator">
          <form onSubmit={lookup} className="flex flex-col gap-2 sm:flex-row">
            <label htmlFor="ti-indicator" className="sr-only">
              Indicator
            </label>
            <div className="relative flex-1">
              <HiOutlineMagnifyingGlass aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input
                id="ti-indicator"
                className="control h-10 pl-9 font-mono text-[13.5px]"
                placeholder="185.220.101.4, evil.example, https://…, or a SHA-256"
                value={indicator}
                onChange={(e) => setIndicator(e.target.value)}
                aria-invalid={lookupError ? true : undefined}
                aria-describedby={lookupError ? 'ti-error' : undefined}
                disabled={configured === false}
              />
            </div>
            <Button type="submit" variant="primary" className="h-10" loading={checking} disabled={configured === false}>
              Check
            </Button>
          </form>
          {lookupError && (
            <p id="ti-error" role="alert" className="mt-2 text-[13px] text-danger-text">
              {lookupError}
            </p>
          )}
          {configured === false && (
            <p className="mt-3 text-[13px] text-ink-muted">
              No provider is set up. Add <code className="font-mono text-ink">VIRUSTOTAL_API_KEY</code> to the backend .env and restart it.
            </p>
          )}
          {result && (
            <>
              <LookupResult r={result} onCreate={() => setCreating(true)} />
              <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={(e) => lookup(e, true)} disabled={checking}>
                Check again without cache
              </button>
            </>
          )}
          {!result && !lookupError && configured !== false && (
            <p className="mt-3 text-[12.5px] text-ink-faint">Private and internal IP addresses are never sent to outside services.</p>
          )}
        </Panel>

        <Panel title="Providers">
          <ul className="space-y-3 text-[13px]">
            {[
              { k: 'virustotal', name: 'VirusTotal', covers: 'IPs, domains, URLs, file hashes' },
              { k: 'abuseipdb', name: 'AbuseIPDB', covers: 'IP addresses' },
            ].map((p) => {
              const on = s?.providers?.[p.k]
              return (
                <li key={p.k} className="flex items-start gap-3">
                  <HiOutlineShieldCheck aria-hidden className={on ? 'mt-0.5 text-lg text-ok' : 'mt-0.5 text-lg text-ink-faint'} />
                  <div>
                    <p className="font-medium">{p.name}</p>
                    <p className="text-[12px] text-ink-faint">{on ? p.covers : 'Not configured'}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </Panel>
      </div>

      <h2 className="mb-3 text-[16px] font-semibold">Threat intel cases</h2>
      <CaseFilters filters={list.filters} setFilters={list.setFilters} resetFilters={list.resetFilters} activeCount={list.activeFilterCount} hide={['source', 'category']} />
      <CaseTable list={list} storageKey="ti-cases" rowActions={actions} />

      {creating && result && <CreateIntelCase result={result} onClose={() => setCreating(false)} />}
    </>
  )
}
