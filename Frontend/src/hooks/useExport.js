import { useCallback, useState } from 'react'
import { useToast } from '../context/ToastContext'
import { downloadBlob } from '../utils/format'

export const EXPORT_FORMATS = {
  csv: { label: 'CSV spreadsheet', done: 'CSV file downloaded' },
  pdf: { label: 'PDF report', done: 'PDF report downloaded' },
  docx: { label: 'Word document', done: 'Word document downloaded' },
}

/**
 * File export ka common flow: busy state, download, toast.
 *   const { busy, run } = useExport()
 *   run('pdf', () => alertsApi.exportOne(id, 'pdf'))
 * request ko { blob, filename } dena chahiye (apiRequest responseType 'blob').
 */
export function useExport() {
  const { addToast } = useToast()
  const [busy, setBusy] = useState(null) // jo format ban raha hai

  const run = useCallback(
    async (format, request) => {
      setBusy(format)
      try {
        const { blob, filename } = await request()
        downloadBlob(blob, filename || `sira-export.${format}`)
        addToast(EXPORT_FORMATS[format]?.done || 'Export downloaded', 'success')
      } catch (err) {
        addToast(err.message, 'error')
      } finally {
        setBusy(null)
      }
    },
    [addToast]
  )

  return { busy, run }
}
