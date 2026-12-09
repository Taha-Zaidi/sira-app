import { HiOutlineArrowDownTray, HiOutlineDocument, HiOutlineDocumentText, HiOutlineTableCells } from 'react-icons/hi2'
import { EXPORT_FORMATS } from '../../hooks/useExport'
import { Menu } from './Menu'

const ICONS = { csv: HiOutlineTableCells, pdf: HiOutlineDocumentText, docx: HiOutlineDocument }

/**
 * "Export ▾" dropdown: CSV / PDF / Word. PDF aur Word par SIRA letterhead aata hai.
 *   <ExportMenu onExport={(format) => ...} busy={busy} formats={['pdf', 'docx']} />
 */
export function ExportMenu({ onExport, busy, formats = ['csv', 'pdf', 'docx'], label = 'Export', heading = 'Uses the current filters', ...menuProps }) {
  return (
    <Menu
      label={busy ? 'Exporting…' : label}
      icon={HiOutlineArrowDownTray}
      disabled={Boolean(busy)}
      items={[
        heading ? { heading } : null,
        ...formats.map((format) => ({ label: EXPORT_FORMATS[format].label, icon: ICONS[format], onClick: () => onExport(format) })),
      ]}
      {...menuProps}
    />
  )
}
