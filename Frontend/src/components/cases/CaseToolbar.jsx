import { HiOutlinePlus, HiOutlineSquare2Stack } from 'react-icons/hi2'
import { useAuth } from '../../context/AuthContext'
import { LEAD_ROLES } from '../../constant/roles'
import { STATUSES } from '../../constant/options'
import { Button, ExportMenu, Menu } from '../ui'

// Header ke buttons: Create (agar is page par ho), Bulk actions (lead), Export.
export function CaseToolbar({ list, onCreate, createLabel = 'Create case' }) {
  const { user, can } = useAuth()
  const isLead = can('cases.assign') && LEAD_ROLES.includes(user?.role)
  const count = list.selected.size

  return (
    <>
      {onCreate && can('cases.create') && (
        <Button variant="primary" icon={HiOutlinePlus} onClick={onCreate}>
          {createLabel}
        </Button>
      )}
      {isLead && (
        <Menu
          label={count ? `Bulk actions (${count})` : 'Bulk actions'}
          icon={HiOutlineSquare2Stack}
          disabled={list.busy}
          items={[
            { heading: count ? `Set status of ${count} selected` : 'Select cases in the table first' },
            ...STATUSES.map((s) => ({ label: s, disabled: !count, onClick: () => list.bulkStatus(s) })),
            count ? { divider: true } : null,
            count ? { label: 'Clear selection', onClick: () => list.setSelected(new Set()) } : null,
          ]}
        />
      )}
      {can('cases.export') && <ExportMenu onExport={list.exportCases} busy={list.exporting} />}
    </>
  )
}
