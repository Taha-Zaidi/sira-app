import { Link, useNavigate } from 'react-router-dom'
import { HiEllipsisHorizontal, HiOutlineBriefcase } from 'react-icons/hi2'
import { formatDateTime, timeAgo } from '../../utils/format'
import { DataTable, EmptyState, Menu, SeverityBadge, StageBadge, StatusBadge } from '../ui'

const SOURCE_LABEL = { wazuh: 'Wazuh', manual: 'Manual', threat_intel: 'Threat intel' }

/**
 * Cases ki table (Cases page + Incident Management).
 * rowActions(row) -> menu items (escalate, resolve...). onCreate: empty state ka button.
 */
export function CaseTable({ list, soc = true, selectable, storageKey, rowActions, onCreate, onCreateLabel = 'Create case', emptyHint, hideStage }) {
  const navigate = useNavigate()
  const columns = [
    {
      key: 'subject',
      header: 'Subject',
      sortKey: 'title',
      hideable: false,
      render: (t) => (
        <div className="min-w-[240px] max-w-[460px]">
          <Link to={`/dashboard/cases/${t._id}`} onClick={(e) => e.stopPropagation()} className="line-clamp-2 font-medium text-ink hover:text-brand">
            {t.title}
          </Link>
          <span className="mt-0.5 block font-mono text-[11.5px] text-ink-faint">{t.ticketCode}</span>
        </div>
      ),
    },
    soc && { key: 'category', header: 'Category', sortKey: 'category', hideBelow: 'lg', render: (t) => <span className="text-ink-muted">{t.category || 'Other'}</span> },
    !hideStage && { key: 'stage', header: 'Type', hideBelow: 'md', render: (t) => <StageBadge value={t.stage} /> },
    soc && { key: 'source', header: 'Source', hideBelow: 'xl', defaultHidden: true, render: (t) => <span className="text-ink-muted">{SOURCE_LABEL[t.source] || 'Manual'}</span> },
    {
      key: 'date',
      header: 'Date',
      sortKey: 'createdAt',
      hideBelow: 'sm',
      render: (t) => (
        <time dateTime={t.createdAt} title={formatDateTime(t.createdAt)} className="whitespace-nowrap text-ink-muted">
          {timeAgo(t.createdAt)}
        </time>
      ),
    },
    { key: 'severity', header: 'Severity', sortKey: 'severity', render: (t) => <SeverityBadge value={t.severity} /> },
    soc && { key: 'alerts', header: 'Alerts', align: 'right', hideBelow: 'lg', render: (t) => <span className="tabular text-ink-muted">{t.alertCount || 1}</span> },
    { key: 'status', header: 'Status', sortKey: 'status', render: (t) => <StatusBadge value={t.status} /> },
    soc && { key: 'assignee', header: 'Assigned to', hideBelow: 'md', render: (t) => <span className="whitespace-nowrap text-ink-muted">{t.assignedTo?.name || 'Unassigned'}</span> },
    rowActions && {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      hideable: false,
      align: 'right',
      render: (t) => (
        <div onClick={(e) => e.stopPropagation()}>
          <Menu
            items={rowActions(t)}
            trigger={(p) => (
              <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={`Actions for ${t.ticketCode}`} {...p}>
                <HiEllipsisHorizontal aria-hidden className="text-lg" />
              </button>
            )}
          />
        </div>
      ),
    },
  ].filter(Boolean)

  return (
    <DataTable
      columns={columns}
      rows={list.tickets}
      loading={list.loading}
      error={list.error}
      onRetry={list.reload}
      sort={list.sort}
      onSort={list.onSort}
      selectable={selectable}
      selected={list.selected}
      onSelectedChange={list.setSelected}
      rowLabel={(t) => t.ticketCode}
      onRowClick={(t) => navigate(`/dashboard/cases/${t._id}`)}
      storageKey={storageKey}
      pagination={list.pagination}
      onPage={(page) => list.setFilters({ page }, { resetPage: false })}
      onLimit={(limit) => list.setFilters({ limit })}
      empty={
        <EmptyState
          icon={HiOutlineBriefcase}
          title={list.activeFilterCount ? 'No cases match these filters' : 'No cases yet'}
          description={
            list.activeFilterCount
              ? 'Change or clear the filters to see more.'
              : emptyHint || 'Cases appear here when alerts arrive or when someone opens one.'
          }
          action={
            list.activeFilterCount ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={list.resetFilters}>
                Clear filters
              </button>
            ) : onCreate ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={onCreate}>
                {onCreateLabel}
              </button>
            ) : null
          }
        />
      }
    />
  )
}
