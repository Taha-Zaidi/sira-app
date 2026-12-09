import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Navigate, useParams } from 'react-router-dom'
import { HiOutlineBellAlert, HiOutlineBriefcase, HiOutlineMagnifyingGlass, HiOutlinePlus, HiOutlineXMark } from 'react-icons/hi2'
import { alertsApi, statsApi } from '../api/endpoints'
import { useApi } from '../hooks/useApi'
import { useAuth } from '../context/AuthContext'
import { usePreferences } from '../context/PreferencesContext'
import { useCaseList } from '../hooks/useCaseList'
import { useDebounce } from '../hooks/useDebounce'
import { useExport } from '../hooks/useExport'
import { useQueryState } from '../hooks/useQueryState'
import { levelToSeverity, SEVERITIES } from '../constant/options'
import { formatDateTime, monthLabel, timeAgo } from '../utils/format'
import { SeverityBarChart, ChartLegend } from '../components/charts/BarChart'
import { CaseFilters } from '../components/cases/CaseFilters'
import { CaseTable } from '../components/cases/CaseTable'
import { CaseToolbar } from '../components/cases/CaseToolbar'
import { CreateCaseDrawer } from '../components/cases/CreateCaseDrawer'
import { AlertDrawer } from '../components/cases/AlertDrawer'
import { CaseFromAlertsModal } from '../components/cases/CaseFromAlertsModal'
import { useCaseActions } from '../components/cases/useCaseActions'
import { Badge, Button, DataTable, DateRange, EmptyState, ErrorState, ExportMenu, FilterSelect, Input, PageHeader, Panel, SeverityBadge, Skeleton, Tabs } from '../components/ui'

const TABS = [
  { value: 'alert', label: 'Alerts', to: '/dashboard/incidents/alert' },
  { value: 'investigation', label: 'Investigations', to: '/dashboard/incidents/investigation' },
  { value: 'incident', label: 'Incidents', to: '/dashboard/incidents/incident' },
]

/**
 * Har page ke buttons PageHeader mein hote hain, magar state (selection, export)
 * tabs ke andar rehti hai. Isliye tabs apne buttons header ke slot mein portal
 * kar dete hain: ek hi jagah, bilkul baqi pages jaisa.
 */
function HeaderSlot({ target, children }) {
  return target ? createPortal(children, target) : null
}

function MonthlyChart({ type }) {
  const { data, loading, error, reload } = useApi((signal) => statsApi.monthly(type, 12, signal), [type])
  const chart = (data?.series || []).map((d) => ({ ...d, label: monthLabel(d.month) }))
  const total = chart.reduce((s, d) => s + d.total, 0)
  return (
    <Panel
      className="mb-4"
      title={`${TABS.find((t) => t.value === type)?.label} per month`}
      actions={<span className="text-[12.5px] text-ink-muted tabular">{total.toLocaleString()} in 12 months</span>}
    >
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <Skeleton className="h-[200px]" />
      ) : (
        <>
          <SeverityBarChart data={chart} height={200} ariaLabel={`${type} per month`} />
          <ChartLegend className="mt-1 justify-end" />
        </>
      )}
    </Panel>
  )
}

const alertDefaults = (limit) => ({ q: '', severity: '', ticketed: '', source: '', from: '', to: '', page: 1, limit })

function AlertsView({ headerTarget }) {
  const { can } = useAuth()
  const { alertsPerPage, alertOrder } = usePreferences()
  const defaults = useMemo(() => alertDefaults(alertsPerPage), [alertsPerPage])
  const [f, setF, reset] = useQueryState(defaults)
  const q = useDebounce(f.q)
  // order: Settings ki "Alert order" (recent = naye pehle, old = purane pehle)
  const params = { ...f, q, order: alertOrder === 'old' ? 'asc' : 'desc' }
  const { data, loading, error, reload } = useApi((signal) => alertsApi.list(params, signal), [JSON.stringify(params)])
  const [openId, setOpenId] = useState(null)
  const active = ['q', 'severity', 'ticketed', 'source', 'from', 'to'].filter((k) => f[k]).length
  const exporter = useExport()
  const exportAlerts = (format) => exporter.run(format, () => alertsApi.exportList({ ...params, page: undefined, limit: undefined, order: undefined }, format))

  // Selection pages ke paar bhi rehti hai; filters badlein to saaf.
  const [selected, setSelected] = useState(() => new Set())
  const known = useRef(new Map()) // id -> alert (doosre page wale alerts bhi yaad)
  useEffect(() => {
    for (const a of data?.alerts || []) known.current.set(a._id, a)
  }, [data])
  const filterKey = JSON.stringify({ ...params, page: undefined, limit: undefined })
  useEffect(() => setSelected(new Set()), [filterKey])
  const selectedAlerts = useMemo(() => [...selected].map((id) => known.current.get(id)).filter(Boolean), [selected])
  const exportSelected = (format) => exporter.run(format, () => alertsApi.exportSelected([...selected], format))
  const [creatingFrom, setCreatingFrom] = useState(false)
  const [creatingManual, setCreatingManual] = useState(false)
  const n = selected.size

  const columns = [
    {
      key: 'rule',
      header: 'Alert',
      hideable: false,
      render: (a) => (
        <div className="min-w-[240px] max-w-[520px]">
          <button type="button" className="line-clamp-2 text-left font-medium text-ink hover:text-brand" onClick={(e) => { e.stopPropagation(); setOpenId(a._id) }}>
            {a.ruleDescription}
          </button>
          <span className="mt-0.5 block font-mono text-[11.5px] text-ink-faint">Rule {a.ruleId}</span>
        </div>
      ),
    },
    { key: 'agent', header: 'Agent', hideBelow: 'md', render: (a) => <span className="text-ink-muted">{a.agentName}</span> },
    { key: 'source', header: 'Source', hideBelow: 'lg', render: (a) => (a.source === 'threat_intel' ? <Badge tone="var(--color-sev-high)">Threat intel</Badge> : <span className="text-ink-muted">Wazuh</span>) },
    { key: 'time', header: 'Time', hideBelow: 'sm', render: (a) => <time title={formatDateTime(a.timestamp)} className="whitespace-nowrap text-ink-muted">{timeAgo(a.timestamp)}</time> },
    { key: 'severity', header: 'Severity', render: (a) => <SeverityBadge value={levelToSeverity(a.ruleLevel)} /> },
    {
      key: 'case',
      header: 'Case',
      render: (a) =>
        a.ticketRef ? (
          <span className="whitespace-nowrap font-mono text-[12px] text-ink-muted">{a.ticketRef.ticketCode}</span>
        ) : (
          <span className="text-[12.5px] text-ink-faint">None</span>
        ),
    },
  ]

  return (
    <>
      <HeaderSlot target={headerTarget}>
        {n > 0 ? (
          <>
            <span className="mr-1 text-[12.5px] font-medium text-brand">
              {n} alert{n === 1 ? '' : 's'} selected
            </span>
            <Button size="sm" variant="ghost" icon={HiOutlineXMark} onClick={() => setSelected(new Set())}>
              Clear
            </Button>
            <ExportMenu size="sm" label="Report" heading="Only the selected alerts" onExport={exportSelected} busy={exporter.busy} />
            {can('cases.create') && (
              <Button variant="primary" icon={HiOutlineBriefcase} onClick={() => setCreatingFrom(true)}>
                Create case
              </Button>
            )}
          </>
        ) : (
          <>
            <ExportMenu onExport={exportAlerts} busy={exporter.busy} />
            {can('cases.create') && (
              <Button variant="primary" icon={HiOutlinePlus} onClick={() => setCreatingManual(true)}>
                Create case
              </Button>
            )}
          </>
        )}
      </HeaderSlot>

      <div className="panel mb-4 flex flex-col gap-2 p-2.5 lg:flex-row lg:flex-wrap lg:items-center">
        <Input icon={HiOutlineMagnifyingGlass} type="search" placeholder="Search rule, agent or rule ID" aria-label="Search alerts" value={f.q} onChange={(e) => setF({ q: e.target.value })} className="w-full lg:w-72" />
        <div className="flex flex-wrap gap-1">
          <FilterSelect label="Severity" value={f.severity} onChange={(v) => setF({ severity: v })} options={SEVERITIES} />
          <FilterSelect label="Case" value={f.ticketed} onChange={(v) => setF({ ticketed: v })} options={[{ value: 'true', label: 'Has case' }, { value: 'false', label: 'No case' }]} />
          <FilterSelect label="Source" value={f.source} onChange={(v) => setF({ source: v })} options={[{ value: 'wazuh', label: 'Wazuh' }, { value: 'threat_intel', label: 'Threat intel' }]} />
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <DateRange from={f.from} to={f.to} onChange={(r) => setF(r)} className="w-full sm:w-auto" />
          {active > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>
              <HiOutlineXMark aria-hidden /> Clear filters ({active})
            </button>
          )}
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={data?.alerts || []}
        loading={loading}
        error={error}
        onRetry={reload}
        onRowClick={(a) => setOpenId(a._id)}
        selectable
        selected={selected}
        onSelectedChange={setSelected}
        storageKey="alerts"
        pagination={data?.pagination}
        onPage={(page) => setF({ page }, { resetPage: false })}
        onLimit={(limit) => setF({ limit })}
        empty={
          <EmptyState
            icon={HiOutlineBellAlert}
            title={active ? 'No alerts match these filters' : 'No alerts yet'}
            description={active ? 'Change or clear the filters to see more.' : 'Alerts appear here as soon as Wazuh sends them to the webhook.'}
          />
        }
      />
      <AlertDrawer alertId={openId} onClose={() => setOpenId(null)} onCreated={reload} />
      <CaseFromAlertsModal
        open={creatingFrom}
        alerts={selectedAlerts}
        onClose={() => setCreatingFrom(false)}
        onCreated={() => {
          setSelected(new Set())
          reload()
        }}
      />
      <CreateCaseDrawer open={creatingManual} onClose={() => setCreatingManual(false)} defaultStage="investigation" />
    </>
  )
}

function CasesView({ stage, headerTarget }) {
  const list = useCaseList({ stage })
  const actions = useCaseActions(list.reload)
  const [creating, setCreating] = useState(false)
  const createLabel = stage === 'incident' ? 'Create incident' : 'Create investigation'
  return (
    <>
      <HeaderSlot target={headerTarget}>
        <CaseToolbar list={list} onCreate={() => setCreating(true)} createLabel={createLabel} />
      </HeaderSlot>
      <CaseFilters filters={list.filters} setFilters={list.setFilters} resetFilters={list.resetFilters} activeCount={list.activeFilterCount} />
      <CaseTable list={list} selectable storageKey={`im-${stage}`} rowActions={actions} hideStage onCreate={() => setCreating(true)} onCreateLabel={createLabel} />
      <CreateCaseDrawer open={creating} onClose={() => setCreating(false)} defaultStage={stage} />
    </>
  )
}

export default function IncidentManagement() {
  const { tab } = useParams()
  const [headerTarget, setHeaderTarget] = useState(null)

  if (!TABS.some((t) => t.value === tab)) return <Navigate to="/dashboard/incidents/alert" replace />

  return (
    <>
      <PageHeader
        title="Incident management"
        description="Triage alerts, investigate, and escalate confirmed threats to incidents."
        actions={<div ref={setHeaderTarget} className="flex flex-wrap items-center gap-2" />}
      >
        <Tabs items={TABS} label="Stage" />
      </PageHeader>
      <MonthlyChart type={tab} />
      {tab === 'alert' ? (
        <AlertsView key={tab} headerTarget={headerTarget} />
      ) : (
        <CasesView key={tab} stage={tab} headerTarget={headerTarget} />
      )}
    </>
  )
}
