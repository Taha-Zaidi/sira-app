import { HiOutlineArrowTopRightOnSquare, HiOutlineArrowUpCircle, HiOutlineArrowDownCircle, HiOutlineCheckCircle, HiOutlineLockClosed } from 'react-icons/hi2'
import { useNavigate } from 'react-router-dom'
import { ticketsApi } from '../../api/endpoints'
import { useToast } from '../../context/ToastContext'

// Row ke "⋯" menu ke actions: list pages par ek jaisa
export function useCaseActions(onDone) {
  const { addToast } = useToast()
  const navigate = useNavigate()

  const run = async (fn, msg) => {
    try {
      await fn()
      addToast(msg, 'success')
      onDone?.()
    } catch (err) {
      addToast(err.message, 'error')
    }
  }

  return (t) => [
    { label: 'Open case', icon: HiOutlineArrowTopRightOnSquare, onClick: () => navigate(`/dashboard/cases/${t._id}`) },
    t.stage === 'incident'
      ? { label: 'Move back to investigation', icon: HiOutlineArrowDownCircle, onClick: () => run(() => ticketsApi.setStage(t._id, 'investigation'), `${t.ticketCode} moved to investigations`) }
      : { label: 'Escalate to incident', icon: HiOutlineArrowUpCircle, onClick: () => run(() => ticketsApi.setStage(t._id, 'incident'), `${t.ticketCode} escalated to incident`) },
    { divider: true },
    { label: 'Mark resolved', icon: HiOutlineCheckCircle, disabled: t.status === 'Resolved', onClick: () => run(() => ticketsApi.setStatus(t._id, { status: 'Resolved' }), `${t.ticketCode} resolved`) },
    { label: 'Close case', icon: HiOutlineLockClosed, disabled: t.status === 'Closed', onClick: () => run(() => ticketsApi.setStatus(t._id, { status: 'Closed' }), `${t.ticketCode} closed`) },
  ]
}
