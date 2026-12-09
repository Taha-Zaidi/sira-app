import { Navigate, useParams } from 'react-router-dom'
import { PageHeader, Tabs } from '../../components/ui'
import Logs from './Logs'

const TABS = [
  { value: 'activity', label: 'Activity', to: '/dashboard/admin/logs/activity' },
  { value: 'sign-ins', label: 'Sign-ins', to: '/dashboard/admin/logs/sign-ins' },
  { value: 'failed', label: 'Failed actions', to: '/dashboard/admin/logs/failed' },
]

// Administration > Audit logs (sirf SuperAdmin)
export default function AuditLogs() {
  const { tab } = useParams()
  if (!TABS.some((t) => t.value === tab)) return <Navigate to="/dashboard/admin/logs/activity" replace />

  return (
    <>
      <PageHeader title="Audit logs" description="A record of who did what, kept by the server.">
        <Tabs items={TABS} label="Log type" />
      </PageHeader>
      {tab === 'activity' && <Logs key="activity" title="Activity logs" fixed={{}} description="Everything people and the system changed." showSummary />}
      {tab === 'sign-ins' && <Logs key="auth" title="Authentication logs" fixed={{ action: 'auth' }} description="Sign-ins and failed sign-in attempts." />}
      {tab === 'failed' && <Logs key="fail" title="Failed actions" fixed={{ result: 'failure' }} description="Rejected sign-ins and password changes." />}
    </>
  )
}
