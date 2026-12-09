import { useMemo, useState } from 'react'
import { HiOutlineDocumentChartBar } from 'react-icons/hi2'
import { useAuth } from '../context/AuthContext'
import { hasRole, SOC_STAFF_ROLES } from '../constant/roles'
import { useCaseList } from '../hooks/useCaseList'
import { useQueryState } from '../hooks/useQueryState'
import { CaseFilters } from '../components/cases/CaseFilters'
import { CaseTable } from '../components/cases/CaseTable'
import { CaseToolbar } from '../components/cases/CaseToolbar'
import { GenerateReportDrawer } from '../components/cases/GenerateReportDrawer'
import { useCaseActions } from '../components/cases/useCaseActions'
import { Button, PageHeader, Tabs } from '../components/ui'

// Video ke tabs: All | Incident | Threat Intel Case (+ hamari Investigations)
const VIEWS = {
  all: { label: 'All', fixed: {} },
  investigation: { label: 'Investigations', fixed: { stage: 'investigation' } },
  incident: { label: 'Incidents', fixed: { stage: 'incident' } },
  intel: { label: 'Threat intel', fixed: { source: 'threat_intel' } },
}

/**
 * Cases page: yahan cases SIRF dikhte hain (banate nahi — woh Incident management se).
 * Table mein cases tick kar ke unki client report banti hai.
 */
export default function Cases() {
  const { user, can } = useAuth()
  const soc = hasRole(user, SOC_STAFF_ROLES)
  const [{ view }, setView] = useQueryState({ view: 'all', page: 1 })
  const current = VIEWS[view] && soc ? view : 'all'
  const list = useCaseList(VIEWS[current].fixed)
  const actions = useCaseActions(list.reload)
  const [reporting, setReporting] = useState(false)

  // Selection pages ke paar bhi rehti hai: report ke liye IDs wahin se
  const selectedIds = useMemo(() => [...list.selected], [list.selected])
  const reportable = can('cases.report') && selectedIds.length > 0

  return (
    <>
      <PageHeader
        title={soc ? 'Cases' : 'My cases'}
        description={soc ? undefined : 'Issues you reported or that were assigned to you.'}
        actions={
          <>
            {can('cases.report') && (
              <Button
                icon={HiOutlineDocumentChartBar}
                onClick={() => setReporting(true)}
                disabled={!selectedIds.length}
                title={selectedIds.length ? `Build a report from ${selectedIds.length} selected case${selectedIds.length === 1 ? '' : 's'}` : 'Tick cases in the table first'}
              >
                {selectedIds.length ? `Generate report (${selectedIds.length})` : 'Generate report'}
              </Button>
            )}
            <CaseToolbar list={list} />
          </>
        }
      >
        {soc && (
          <Tabs
            label="Case type"
            value={current}
            onChange={(v) => {
              list.setSelected(new Set())
              setView({ view: v }) // page bhi 1 par wapas
            }}
            items={Object.entries(VIEWS).map(([value, v]) => ({ value, label: v.label }))}
          />
        )}
      
      </PageHeader>

      <CaseFilters
        filters={list.filters}
        setFilters={list.setFilters}
        resetFilters={list.resetFilters}
        activeCount={list.activeFilterCount}
        soc={soc}
        hide={current === 'intel' ? ['source'] : []}
      />

      <CaseTable
        list={list}
        soc={soc}
        selectable={soc}
        storageKey={soc ? 'cases' : undefined}
        rowActions={soc ? actions : undefined}
        hideStage={current === 'investigation' || current === 'incident'}
        emptyHint="Cases are opened and edited from Incident management."
      />

      {reportable && (
        <GenerateReportDrawer open={reporting} onClose={() => setReporting(false)} caseIds={selectedIds} />
      )}
    </>
  )
}
