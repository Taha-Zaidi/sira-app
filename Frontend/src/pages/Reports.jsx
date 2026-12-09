import { HiOutlinePrinter } from 'react-icons/hi2'
import { statsApi } from '../api/endpoints'
import { useApi } from '../hooks/useApi'
import { useQueryState } from '../hooks/useQueryState'
import { useExport } from '../hooks/useExport'
import { SEVERITIES, SEVERITY_TONE, STATUS_TONE, STATUSES, levelToSeverity } from '../constant/options'
import { ROLE_LABELS } from '../constant/roles'
import { formatDateTime, formatNumber } from '../utils/format'
import { RankList } from '../components/charts/RankList'
import { Button, DataTable, ErrorState, ExportMenu, PageHeader, PageLoader, Panel, SeveritySpectrum, Tabs } from '../components/ui'

const PERIODS = [
  { value: '1', label: '24 hours' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
]

function Metric({ label, value, hint }) {
  return (
    <div className="tile p-4">
      <p className="text-[12.5px] text-ink-muted">{label}</p>
      <p className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] tabular">{value}</p>
      {hint && <p className="mt-2 text-[12px] text-ink-faint">{hint}</p>}
    </div>
  )
}

export default function Reports() {
  const [{ days }, setQ] = useQueryState({ days: '7' })
  const { data: r, loading, error, reload } = useApi((signal) => statsApi.report(days, signal), [days])
  const exporter = useExport()

  return (
    <>
      <PageHeader
        title="Reports"
        description={r ? `Generated ${formatDateTime(r.period.generatedAt)}` : 'Activity summary for the SOC team.'}
        actions={
          <div className="flex flex-wrap gap-2" data-print-hide>
            <Tabs items={PERIODS} value={days} onChange={(v) => setQ({ days: v })} label="Period" size="sm" />
            <ExportMenu
              heading={`SIRA report, ${PERIODS.find((p) => p.value === days)?.label.toLowerCase()}`}
              onExport={(format) => exporter.run(format, () => statsApi.exportReport(days, format))}
              busy={exporter.busy}
            />
            <Button icon={HiOutlinePrinter} disabled={!r} onClick={() => window.print()}>
              Print
            </Button>
          </div>
        }
      />

      {error ? (
        <div className="panel">
          <ErrorState error={error} onRetry={reload} />
        </div>
      ) : loading && !r ? (
        <PageLoader label="Building report" />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label="Alerts received" value={formatNumber(r.alerts.total)} />
            <Metric label="Cases created" value={formatNumber(r.tickets.created)} />
            <Metric label="Cases resolved" value={formatNumber(r.tickets.resolved)} hint={r.tickets.avgResolutionHours != null ? `${r.tickets.avgResolutionHours} hours on average` : undefined} />
            <Metric label="Open backlog" value={formatNumber(r.tickets.openBacklog)} hint={`${formatNumber(r.tickets.unassignedOpen)} unassigned`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Alerts by severity">
              <SeveritySpectrum counts={r.alerts.bySeverity} height={10} className="mb-4" />
              <RankList items={SEVERITIES.map((s) => ({ name: s, count: r.alerts.bySeverity[s] || 0, color: SEVERITY_TONE[s] }))} />
            </Panel>
            <Panel title="Cases by status (created in period)">
              <RankList items={STATUSES.map((s) => ({ name: s, count: r.tickets.byStatus[s] || 0, color: STATUS_TONE[s] }))} />
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Top rules">
              <RankList
                items={r.alerts.topRules.map((x) => ({ name: `${x.ruleId}: ${x.description}`, count: x.count, color: SEVERITY_TONE[levelToSeverity(x.maxLevel)] }))}
              />
            </Panel>
            <Panel title="Top agents">
              <RankList items={r.alerts.topAgents.map((x) => ({ name: x.name, count: x.count, color: SEVERITY_TONE[levelToSeverity(x.maxLevel)] }))} />
            </Panel>
          </div>

          <div>
            <h2 className="mb-3 text-[15px] font-semibold">Team workload</h2>
            <DataTable
              rowKey={(w) => w.userId}
              rows={r.workload}
              columns={[
                { key: 'name', header: 'Analyst', render: (w) => <span className="font-medium">{w.name}</span> },
                { key: 'role', header: 'Role', hideBelow: 'sm', render: (w) => <span className="text-ink-muted">{ROLE_LABELS[w.role] || w.role}</span> },
                { key: 'open', header: 'Open', align: 'right', render: (w) => <span className="tabular">{w.open}</span> },
                { key: 'resolved', header: 'Resolved', align: 'right', render: (w) => <span className="tabular">{w.resolved}</span> },
              ]}
              empty={<p className="py-8 text-center text-[13px] text-ink-faint">No cases are assigned yet.</p>}
            />
          </div>
        </div>
      )}
    </>
  )
}
