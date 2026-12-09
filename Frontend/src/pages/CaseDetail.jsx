import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  HiArrowLeft,
  HiOutlineArrowUpCircle,
  HiOutlineArrowDownCircle,
  HiOutlinePencilSquare,
  HiOutlineArrowPath,
  HiOutlinePaperAirplane,
  HiOutlineArrowTopRightOnSquare,
} from 'react-icons/hi2'
import { ticketsApi } from '../api/endpoints'
import { useApi } from '../hooks/useApi'
import { useAssignableUsers } from '../hooks/useUsers'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { hasRole, ROLE_LABELS, SOC_STAFF_ROLES } from '../constant/roles'
import { CATEGORIES, levelToSeverity, riskScore, SEVERITIES, STATUSES } from '../constant/options'
import { formatDateTime, formatDuration, timeAgo } from '../utils/format'
import { cn } from '../utils/cn'
import {
  Avatar, Button, DetailList, EmptyState, ErrorState, PageLoader, Panel, ScoreRing,
  SeverityBadge, StageBadge, StatusBadge, Textarea, VerdictBadge,
} from '../components/ui'

// Chhota inline dropdown (status / severity / priority / category)
function InlineSelect({ label, value, options, onChange, disabled }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] text-ink-faint">{label}</span>
      <select className="control h-8 text-[12.5px]" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        {options.map((o) => {
          const opt = typeof o === 'string' ? { value: o, label: o } : o
          return (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          )
        })}
      </select>
    </label>
  )
}

// Padhne ke liye text, "Edit" par textarea (analysis, remediation)
function EditableText({ title, value, placeholder, onSave, canEdit }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value || '')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    const ok = await onSave(draft)
    setSaving(false)
    if (ok) setEditing(false)
  }

  return (
    <Panel
      title={title}
      actions={
        canEdit && !editing ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setDraft(value || '')
              setEditing(true)
            }}
          >
            <HiOutlinePencilSquare aria-hidden /> Edit
          </button>
        ) : null
      }
    >
      {editing ? (
        <div className="space-y-3">
          <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={6} aria-label={title} autoFocus maxLength={10000} />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={save} loading={saving}>
              Save
            </Button>
          </div>
        </div>
      ) : value ? (
        <p className="prose-plain text-[13.5px] leading-relaxed text-ink-muted">{value}</p>
      ) : (
        <p className="text-[13px] text-ink-faint">{placeholder}</p>
      )}
    </Panel>
  )
}

const ACTIVITY_TEXT = {
  created: (a) => a.note || 'Created the case',
  status: (a) => `Changed status from ${a.from} to ${a.to}`,
  severity: (a) => `Changed severity from ${a.from} to ${a.to}`,
  assigned: (a) => (a.from ? `Reassigned from ${a.from} to ${a.to}` : `Assigned to ${a.to}`),
  stage: (a) => (a.to === 'incident' ? 'Escalated to incident' : 'Moved back to investigation'),
  updated: (a) => a.note || 'Updated details',
  enrichment: (a) => a.note || 'Threat intel checked',
}

function Timeline({ items = [] }) {
  if (!items.length) return <p className="text-[13px] text-ink-faint">No activity yet.</p>
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {[...items].reverse().map((a, i) => (
        <li key={a._id || i} className="relative">
          <span
            aria-hidden
            className={cn(
              'absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-panel',
              a.type === 'stage' ? 'bg-sev-critical' : a.type === 'enrichment' ? 'bg-sev-high' : a.type === 'created' ? 'bg-brand' : 'bg-line-strong'
            )}
          />
          <p className="text-[13px] text-ink">{ACTIVITY_TEXT[a.type]?.(a) || a.type}</p>
          <p className="mt-0.5 text-[12px] text-ink-faint">
            {a.actorName || "System"}, <time title={formatDateTime(a.timestamp)}>{timeAgo(a.timestamp)}</time>
          </p>
        </li>
      ))}
    </ol>
  )
}

function Comments({ ticket, onAdded }) {
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const { addToast } = useToast()

  const send = async (e) => {
    e.preventDefault()
    if (!message.trim()) return
    setSending(true)
    try {
      const comments = await ticketsApi.comment(ticket._id, message.trim())
      setMessage('')
      onAdded(comments)
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <Panel title={`Notes (${ticket.comments?.length || 0})`}>
      <ul className="mb-4 space-y-4">
        {(ticket.comments || []).map((c, i) => {
          const name = c.sender?.name || c.senderName || 'Unknown'
          return (
            <li key={c._id || i} className="flex gap-3">
              <Avatar name={name} size={30} />
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px]">
                  <span className="font-medium text-ink">{name}</span>
                  <span className="ml-2 text-ink-faint">{ROLE_LABELS[c.sender?.role || c.senderRole] || ''}</span>
                  <time className="ml-2 text-ink-faint" title={formatDateTime(c.timestamp)}>
                    {timeAgo(c.timestamp)}
                  </time>
                </p>
                <p className="prose-plain mt-1 text-[13.5px] text-ink-muted">{c.message}</p>
              </div>
            </li>
          )
        })}
        {!ticket.comments?.length && <li className="text-[13px] text-ink-faint">No notes yet. Add what you found or what you need.</li>}
      </ul>
      <form onSubmit={send} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={2}
          placeholder="Write a note"
          aria-label="New note"
          className="min-h-[2.75rem] flex-1"
          maxLength={5000}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(e)
          }}
        />
        <Button type="submit" variant="primary" icon={HiOutlinePaperAirplane} loading={sending} disabled={!message.trim()}>
          Add note
        </Button>
      </form>
    </Panel>
  )
}

function GroupedAlerts({ id }) {
  const { data, loading, error, reload } = useApi((signal) => ticketsApi.alerts(id, signal), [id])
  return (
    <Panel title={`Related alerts${data ? ` (${data.total})` : ''}`} bodyClassName="p-0">
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading ? (
        <p className="p-4 text-[13px] text-ink-faint">Loading alerts…</p>
      ) : !data?.alerts.length ? (
        <p className="p-4 text-[13px] text-ink-faint">This case was not created from an alert.</p>
      ) : (
        <ul className="divide-y divide-line">
          {data.alerts.map((a) => (
            <li key={a._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-[13px]">
              <SeverityBadge value={levelToSeverity(a.ruleLevel)} />
              <span className="min-w-0 flex-1 truncate" title={a.ruleDescription}>
                {a.ruleDescription}
              </span>
              <span className="font-mono text-[12px] text-ink-faint">{a.srcIp || a.agentName}</span>
              <time className="text-[12px] text-ink-faint" title={formatDateTime(a.timestamp)}>
                {timeAgo(a.timestamp)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function ThreatIntelPanel({ ticket, onRecheck }) {
  const rows = ticket.enrichment || []
  if (!rows.length && !ticket.intel?.indicator) return null
  return (
    <Panel
      title="Threat intelligence"
      actions={
        rows.length ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onRecheck}>
            <HiOutlineArrowPath aria-hidden /> Check again
          </button>
        ) : null
      }
      bodyClassName="p-0"
    >
      <ul className="divide-y divide-line">
        {ticket.intel?.indicator && (
          <li className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]">
            <span className="font-mono text-ink">{ticket.intel.indicator}</span>
            <VerdictBadge value={ticket.intel.verdict} />
            <span className="text-ink-faint">{ticket.intel.provider}</span>
          </li>
        )}
        {rows.map((r) => (
          <li key={r.ip} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-[13px]">
            <span className="font-mono text-ink">{r.ip}</span>
            <VerdictBadge value={r.verdict} />
            {r.abuseipdb && <span className="text-ink-muted">AbuseIPDB {r.abuseipdb.score}/100</span>}
            {r.virustotal && (
              <span className="text-ink-muted">
                VirusTotal {r.virustotal.malicious} of {r.virustotal.totalEngines}
              </span>
            )}
            {(r.abuseipdb?.countryCode || r.virustotal?.country) && <span className="text-ink-faint">{r.abuseipdb?.countryCode || r.virustotal?.country}</span>}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

export default function CaseDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, can } = useAuth()
  const soc = hasRole(user, SOC_STAFF_ROLES)
  // Page dekhna alag baat, badalna alag: Role permissions se decide hota hai
  const canEdit = can('cases.edit')
  const canAssignCase = can('cases.assign')
  const canComment = can('cases.comment')
  const { users, canAssign } = useAssignableUsers()
  const { addToast } = useToast()
  const { data: t, loading, error, reload, setData } = useApi((signal) => ticketsApi.get(id, signal), [id])

  if (loading && !t) return <PageLoader label="Loading case" />
  if (error && !t) {
    return (
      <div className="panel">
        {error.statusCode === 404 || error.statusCode === 400 ? (
          <EmptyState title="Case not found" description="It may have been removed, or the link is wrong." action={<Link to="/dashboard/cases" className="btn btn-primary">Back to cases</Link>} />
        ) : (
          <ErrorState error={error} onRetry={reload} />
        )}
      </div>
    )
  }

  // Server ka jawab aane ke baad poora case dobara (populate wale fields ke liye)
  const act = async (fn, msg) => {
    try {
      await fn()
      if (msg) addToast(msg, 'success')
      reload()
      return true
    } catch (err) {
      addToast(err.message, 'error')
      return false
    }
  }

  const stage = t.stage || 'investigation'
  const closed = ['Resolved', 'Closed'].includes(t.status)
  const age = (closed ? new Date(t.updatedAt) : new Date()) - new Date(t.createdAt)
  const firstAssign = t.activity?.find((a) => a.type === 'assigned')

  return (
    <>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <button type="button" className="btn btn-ghost btn-icon mt-0.5 shrink-0" onClick={() => navigate(-1)} aria-label="Back">
            <HiArrowLeft aria-hidden className="text-lg" />
          </button>
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12.5px] text-ink-faint">{t.ticketCode}</span>
              {soc && <StageBadge value={stage} />}
              <StatusBadge value={t.status} />
            </div>
            <h1 className="text-[20px] font-semibold leading-snug tracking-[-0.01em] sm:text-[22px]">{t.title}</h1>
          </div>
        </div>
        {soc && canEdit && (
          <div className="flex flex-wrap gap-2">
            {stage === 'incident' ? (
              <Button icon={HiOutlineArrowDownCircle} onClick={() => act(() => ticketsApi.setStage(t._id, 'investigation'), 'Moved back to investigation')}>
                Move to investigation
              </Button>
            ) : (
              <Button variant="danger" icon={HiOutlineArrowUpCircle} onClick={() => act(() => ticketsApi.setStage(t._id, 'incident'), 'Escalated to incident')}>
                Escalate to incident
              </Button>
            )}
            {!closed && (
              <Button variant="primary" onClick={() => act(() => ticketsApi.setStatus(t._id, { status: 'Resolved' }), 'Case resolved')}>
                Resolve
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <Panel title="Details">
            {soc && canEdit && (
              <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
                <InlineSelect label="Status" value={t.status} options={STATUSES} onChange={(v) => act(() => ticketsApi.setStatus(t._id, { status: v }), `Status set to ${v}`)} />
                <InlineSelect label="Severity" value={t.severity} options={SEVERITIES} onChange={(v) => act(() => ticketsApi.setStatus(t._id, { severity: v }), `Severity set to ${v}`)} />
                <InlineSelect label="Priority" value={t.priority || 'Medium'} options={SEVERITIES} onChange={(v) => act(() => ticketsApi.update(t._id, { priority: v }), `Priority set to ${v}`)} />
                <InlineSelect label="Category" value={t.category || 'Other'} options={CATEGORIES} onChange={(v) => act(() => ticketsApi.update(t._id, { category: v }), `Category set to ${v}`)} />
              </div>
            )}
            <DetailList
              items={[
                !soc && { label: 'Severity', value: <SeverityBadge value={t.severity} /> },
                { label: 'Created', value: formatDateTime(t.createdAt) },
                { label: 'Last update', value: formatDateTime(t.updatedAt) },
                { label: 'Opened by', value: t.createdBy?.name || 'System' },
                soc && { label: 'Source', value: { wazuh: 'Wazuh', manual: 'Manual', threat_intel: 'Threat intel' }[t.source] || 'Manual' },
                t.alertRef && { label: 'Agent', value: `${t.alertRef.agentName} (rule ${t.alertRef.ruleId}, level ${t.alertRef.ruleLevel})` },
                soc && t.sourceIps?.length > 0 && { label: 'Source IPs', value: <span className="font-mono text-[12.5px]">{t.sourceIps.join(', ')}</span> },
                { label: 'Description', value: <span className="prose-plain text-ink-muted">{t.description}</span>, wide: true },
              ]}
            />
          </Panel>

          {soc && (
            <>
              <EditableText
                title="Analysis summary"
                value={t.analysisSummary}
                placeholder="No analysis recorded yet."
                canEdit={canEdit}
                onSave={(v) => act(() => ticketsApi.update(t._id, { analysisSummary: v }), 'Analysis saved')}
              />
              <div className="grid gap-4 lg:grid-cols-2">
                <EditableText
                  title="Remediation details"
                  value={t.remediation}
                  placeholder="What should be done to contain and fix this?"
                  canEdit={canEdit}
                  onSave={(v) => act(() => ticketsApi.update(t._id, { remediation: v }), 'Remediation saved')}
                />
                <EditableText
                  title="Implemented remediation"
                  value={t.implementedRemediation}
                  placeholder="What has already been done?"
                  canEdit={canEdit}
                  onSave={(v) => act(() => ticketsApi.update(t._id, { implementedRemediation: v }), 'Implemented remediation saved')}
                />
              </div>
              <ThreatIntelPanel ticket={t} onRecheck={() => act(() => ticketsApi.enrich(t._id), 'Threat intel check started. Results appear in the timeline.')} />
              {can('alerts.view') && <GroupedAlerts id={t._id} />}
            </>
          )}

          {canComment ? <Comments ticket={t} onAdded={(comments) => setData((d) => ({ ...d, comments }))} /> : null}
        </div>

        <aside className="space-y-4">
          {soc && (
            <Panel bodyClassName="flex flex-col items-center gap-4 py-6">
              <ScoreRing score={riskScore(t)} />
              <p className="max-w-[16rem] text-center text-[12px] text-ink-faint">Based on severity, alert volume, threat intel and stage.</p>
            </Panel>
          )}

          <Panel title="Assigned to">
            <div className="flex items-center gap-3">
              {t.assignedTo ? (
                <>
                  <Avatar name={t.assignedTo.name} size={36} />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{t.assignedTo.name}</p>
                    <p className="text-[12px] text-ink-faint">{ROLE_LABELS[t.assignedTo.role]}</p>
                  </div>
                </>
              ) : (
                <p className="text-[13px] text-ink-faint">Nobody yet.</p>
              )}
            </div>
            {canAssign && canAssignCase && (
              <select
                className="control mt-3"
                aria-label="Assign case"
                value={t.assignedTo?._id || ''}
                onChange={(e) => e.target.value && act(() => ticketsApi.assign(t._id, e.target.value), 'Case assigned')}
              >
                <option value="">{t.assignedTo ? 'Reassign to…' : 'Assign to…'}</option>
                {users.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name}
                  </option>
                ))}
              </select>
            )}
          </Panel>

          <Panel title="Time">
            <DetailList
              className="sm:grid-cols-1"
              items={[
                { label: closed ? 'Time to close' : 'Open for', value: formatDuration(age) },
                soc && { label: 'Time to first assignment', value: firstAssign ? formatDuration(new Date(firstAssign.timestamp) - new Date(t.createdAt)) : 'Not assigned' },
                soc && t.alertCount > 1 && { label: 'Grouped alerts', value: `${t.alertCount} (last ${timeAgo(t.lastAlertAt)})` },
              ]}
            />
          </Panel>

          <Panel title="Timeline">
            <Timeline items={t.activity} />
          </Panel>

          {t.intel?.indicator && (
            <a
              className="btn btn-secondary w-full"
              href={`https://www.virustotal.com/gui/search/${encodeURIComponent(t.intel.indicator)}`}
              target="_blank"
              rel="noreferrer noopener"
            >
              <HiOutlineArrowTopRightOnSquare aria-hidden /> Open on VirusTotal
            </a>
          )}
        </aside>
      </div>
    </>
  )
}
