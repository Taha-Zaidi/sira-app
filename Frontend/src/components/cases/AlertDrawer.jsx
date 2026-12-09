import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { alertsApi } from '../../api/endpoints'
import { useApi } from '../../hooks/useApi'
import { useAssignableUsers } from '../../hooks/useUsers'
import { useToast } from '../../context/ToastContext'
import { levelToSeverity, SEVERITIES } from '../../constant/options'
import { formatDateTime } from '../../utils/format'
import { Button, DetailList, Drawer, ErrorState, ExportMenu, Field, Select, SeverityBadge, Skeleton, StatusBadge, Badge } from '../ui'
import { useExport } from '../../hooks/useExport'

// Alert ki tafseel + "Create case" (backend: POST /api/alerts/:id/create-ticket)
export function AlertDrawer({ alertId, onClose, onCreated }) {
  const { data, loading, error, reload } = useApi((signal) => alertsApi.get(alertId, signal), [alertId], { enabled: Boolean(alertId) })
  const { users, canAssign } = useAssignableUsers()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState({ severity: '', assignedTo: '' })
  const [saving, setSaving] = useState(false)
  const [showRaw, setShowRaw] = useState(false)

  const alert = data?.alert
  const ticket = data?.ticket
  const suggested = alert ? levelToSeverity(alert.ruleLevel) : 'Medium'

  const create = async () => {
    setSaving(true)
    try {
      const t = await alertsApi.createTicket(alertId, {
        severity: form.severity || suggested,
        assignedTo: form.assignedTo || undefined,
      })
      addToast(`Case ${t.ticketCode} created from alert`, 'success')
      onCreated?.()
      navigate(`/dashboard/cases/${t._id}`)
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const exporter = useExport()
  const exportAlert = (format) => exporter.run(format, () => alertsApi.exportOne(alertId, format))
  const download = alert ? (
    <ExportMenu onExport={exportAlert} busy={exporter.busy} formats={['pdf', 'docx']} label="Download" heading="Full alert detail" align="left" />
  ) : null

  const mitre = alert?.rawAlert?.rule?.mitre
  const srcip = alert?.rawAlert?.data?.srcip

  return (
    <Drawer
      open={Boolean(alertId)}
      onClose={onClose}
      title="Alert details"
      size="lg"
      footer={
        alert ? (
          <>
            <div className="mr-auto">{download}</div>
            {!ticket && (
              <>
                <Button variant="ghost" onClick={onClose}>
                  Cancel
                </Button>
                <Button variant="primary" onClick={create} loading={saving}>
                  Create case from alert
                </Button>
              </>
            )}
          </>
        ) : null
      }
    >
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading || !alert ? (
        <div className="space-y-3">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
      ) : (
        <div className="space-y-6">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <SeverityBadge value={levelToSeverity(alert.ruleLevel)} />
              {alert.source === 'threat_intel' && <Badge tone="var(--color-sev-high)">Threat intel{alert.intelProvider ? `: ${alert.intelProvider}` : ''}</Badge>}
            </div>
            <h3 className="text-[16px] font-semibold leading-snug">{alert.ruleDescription}</h3>
          </div>

          <DetailList
            items={[
              { label: 'Rule', value: <span className="font-mono">{alert.ruleId} (level {alert.ruleLevel})</span> },
              { label: 'Time', value: formatDateTime(alert.timestamp) },
              { label: 'Agent', value: `${alert.agentName} (${alert.agentId})` },
              { label: 'Source IP', value: srcip ? <span className="font-mono">{srcip}</span> : '—' },
              mitre?.tactic?.length && { label: 'MITRE tactics', value: mitre.tactic.join(', '), wide: true },
              mitre?.technique?.length && { label: 'MITRE techniques', value: mitre.technique.join(', '), wide: true },
            ]}
          />

          {ticket ? (
            <div className="tile flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="text-[13px] text-ink-muted">This alert is part of case</p>
                <Link to={`/dashboard/cases/${ticket._id}`} className="font-mono font-medium text-brand hover:underline">
                  {ticket.ticketCode}
                </Link>
                <span className="ml-2 text-[12.5px] text-ink-faint">{ticket.alertCount || 1} alerts grouped</span>
              </div>
              <StatusBadge value={ticket.status} />
            </div>
          ) : (
            <div className="tile space-y-4 p-4">
              <p className="text-[13px] text-ink-muted">No case has been opened for this alert yet.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Severity" hint={`Suggested from rule level: ${suggested}`}>
                  {(p) => <Select {...p} value={form.severity || suggested} onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))} options={SEVERITIES} />}
                </Field>
                {canAssign && (
                  <Field label="Assign to">
                    {(p) => (
                      <Select
                        {...p}
                        value={form.assignedTo}
                        onChange={(e) => setForm((f) => ({ ...f, assignedTo: e.target.value }))}
                        placeholder="Unassigned"
                        options={users.map((u) => ({ value: u._id, label: u.name }))}
                      />
                    )}
                  </Field>
                )}
              </div>
            </div>
          )}

          <div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowRaw((s) => !s)} aria-expanded={showRaw}>
              {showRaw ? 'Hide raw alert' : 'Show raw alert'}
            </button>
            {showRaw && (
              <pre className="mt-3 max-h-[420px] overflow-auto rounded-lg border border-line bg-base p-3 font-mono text-[12px] leading-relaxed text-ink-muted">
                {JSON.stringify(alert.rawAlert, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}
    </Drawer>
  )
}
