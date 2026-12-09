import { useState } from 'react'
import { HiOutlineArrowPath } from 'react-icons/hi2'
import { useAuth } from '../context/AuthContext'
import { statsApi } from '../api/endpoints'
import { useApi } from '../hooks/useApi'
import { useQueryState } from '../hooks/useQueryState'
import { ROLES } from '../constant/roles'
import { daysAgoInput, monthLabel, toInputDate } from '../utils/format'
import { SeverityBarChart, ChartLegend } from '../components/charts/BarChart'
import { RankList } from '../components/charts/RankList'
import { CountTile, DateRange, ErrorState, IconButton, PageHeader, Panel, Skeleton, Tabs } from '../components/ui'

const SECTIONS = [
  { key: 'alerts', title: 'Alerts', accent: 'var(--color-brand)', list: 'alert', breakdown: 'Top agents' },
  { key: 'investigations', title: 'Investigations', accent: 'var(--color-sev-medium)', list: 'investigation', breakdown: 'By category' },
  { key: 'incidents', title: 'Incidents', accent: 'var(--color-sev-critical)', list: 'incident', breakdown: 'By category' },
]

const TREND_TABS = [
  { value: 'alert', label: 'Alerts' },
  { value: 'investigation', label: 'Investigations' },
  { value: 'incident', label: 'Incidents' },
]

function SectionPanel({ section, data, loading, mine, range }) {
  const qs = (extra) => {
    const p = new URLSearchParams({ ...extra, ...(range.from && { from: range.from }), ...(range.to && { to: range.to }) })
    if (mine && section.list !== 'alert') p.set('assigned', 'me')
    return `/dashboard/incidents/${section.list}?${p}`
  }
  const isAlert = section.list === 'alert'
  const s = data?.[section.key]

  return (
    <Panel title={mine ? `My ${section.title.toLowerCase()}` : section.title} bodyClassName="space-y-3">
      <CountTile
        label={`${section.title} open`}
        accent={section.accent}
        total={s?.open.total}
        counts={s?.open.bySeverity}
        loading={loading && !s}
        to={qs(isAlert ? { ticketed: 'false' } : { status: 'active' })}
        linkFor={(sev) => qs(isAlert ? { severity: sev } : { status: 'active', severity: sev })}
      />
      <CountTile
        label={`${section.title} closed`}
        total={s?.closed.total}
        counts={s?.closed.bySeverity}
        loading={loading && !s}
        to={isAlert ? undefined : qs({ status: 'closed' })}
      />
    </Panel>
  )
}

function TrendPanel() {
  const [type, setType] = useState('incident')
  const { data, loading, error, reload } = useApi((signal) => statsApi.monthly(type, 12, signal), [type])
  const chart = (data?.series || []).map((d) => ({ ...d, label: monthLabel(d.month) }))

  return (
    <Panel
      title="Last 12 months"
      actions={<Tabs items={TREND_TABS} value={type} onChange={setType} label="Trend type" size="sm" />}
    >
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <Skeleton className="h-[240px]" />
      ) : (
        <>
          <SeverityBarChart data={chart} height={240} ariaLabel={`${type} per month`} />
          <ChartLegend className="mt-2 justify-end" />
        </>
      )}
    </Panel>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const isAnalyst = user?.role === ROLES.SOC_ANALYST
  const [q, setQ] = useQueryState({ scope: isAnalyst ? 'mine' : 'all', from: daysAgoInput(30), to: toInputDate() })
  const { data, loading, error, reload } = useApi(
    (signal) => statsApi.dashboard({ scope: q.scope, from: q.from, to: q.to }, signal),
    [q.scope, q.from, q.to]
  )
  // env SuperAdmin ke liye backend "mine" ko "all" kar deta hai
  const mine = data ? data.scope === 'mine' : q.scope === 'mine'
  const envAdmin = user?.id === 'env-superadmin'

  return (
    <>
      <PageHeader
        title="My dashboard"
        description="Open and closed work for the selected period. Select a number to see the list behind it."
        actions={
          <>
            {!envAdmin && (
              <select
                className="control h-9 w-auto"
                value={q.scope}
                onChange={(e) => setQ({ scope: e.target.value })}
                aria-label="Whose work to show"
              >
                <option value="mine">Assigned to me</option>
                <option value="all">Whole team</option>
              </select>
            )}
            <DateRange from={q.from} to={q.to} onChange={(r) => setQ(r)} className="w-full sm:w-auto" />
            <IconButton icon={HiOutlineArrowPath} label="Refresh" variant="secondary" onClick={reload} />
          </>
        }
      />

      {error ? (
        <div className="panel">
          <ErrorState error={error} onRetry={reload} />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-3">
            {SECTIONS.map((s) => (
              <SectionPanel key={s.key} section={s} data={data} loading={loading} mine={mine} range={q} />
            ))}
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            {SECTIONS.map((s) => (
              <Panel key={s.key} title={`${s.title}: ${s.breakdown.toLowerCase()}`}>
                {loading && !data ? (
                  <div className="space-y-3">
                    {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-7" />)}
                  </div>
                ) : (
                  <RankList items={data?.[s.key]?.breakdown || []} color={s.accent} />
                )}
              </Panel>
            ))}
          </div>

          <TrendPanel />
        </div>
      )}
    </>
  )
}
