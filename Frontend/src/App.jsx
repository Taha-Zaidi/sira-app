import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './routes/ProtectedRoute'
import AppLayout from './components/layout/AppLayout'
import { PageLoader } from './components/ui'
import { useAuth } from './context/AuthContext'
import { AUDIT_VIEW_ROLES, defaultRouteFor, LEAD_ROLES, SOC_STAFF_ROLES } from './constant/roles'

// Har page alag chunk: pehli load halki, baqi zaroorat par
const Landing = lazy(() => import('./pages/Landing'))
const Login = lazy(() => import('./pages/Login'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Cases = lazy(() => import('./pages/Cases'))
const CaseDetail = lazy(() => import('./pages/CaseDetail'))
const IncidentManagement = lazy(() => import('./pages/IncidentManagement'))
const ThreatIntel = lazy(() => import('./pages/ThreatIntel'))
const Integrations = lazy(() => import('./pages/Integrations'))
const Reports = lazy(() => import('./pages/Reports'))
const Users = lazy(() => import('./pages/admin/Users'))
const Roles = lazy(() => import('./pages/admin/Roles'))
const Settings = lazy(() => import('./pages/Settings'))
const AuditLogs = lazy(() => import('./pages/admin/AuditLogs'))
const NotFound = lazy(() => import('./pages/NotFound'))

function HomeRedirect() {
  const { user, isAuthenticated, loading } = useAuth()
  if (loading) return <PageLoader />
  return <Navigate to={isAuthenticated ? defaultRouteFor(user.role) : '/login'} replace />
}

// Har page ka do tala: role (basic dawa) + feature (Role permissions page ka switch)
const gate = (roles) => (feature) => (el) => (
  <ProtectedRoute roles={roles} feature={feature}>
    {el}
  </ProtectedRoute>
)
const soc = gate(SOC_STAFF_ROLES)
const lead = gate(LEAD_ROLES)
const auditor = gate(AUDIT_VIEW_ROLES)

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Public landing page (website); console /login ke baad */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<AppLayout />}>
            <Route index element={soc('dashboard.view')(<Dashboard />)} />
            <Route path="cases" element={<ProtectedRoute feature="cases.view"><Cases /></ProtectedRoute>} />
            <Route path="cases/:id" element={<ProtectedRoute feature="cases.view"><CaseDetail /></ProtectedRoute>} />
            <Route path="incidents" element={<Navigate to="alert" replace />} />
            <Route path="incidents/:tab" element={soc('incidents.view')(<IncidentManagement />)} />
            <Route path="threat-intel" element={soc('threatIntel.view')(<ThreatIntel />)} />
            <Route path="integrations" element={soc('integrations.view')(<Integrations />)} />
            <Route path="reports" element={soc('reports.view')(<Reports />)} />
            {/* App settings: theme aur alerts ki preferences, har logged-in user ke liye */}
            <Route path="settings" element={<Settings />} />
            {/* Administration: har section alag page */}
            <Route path="admin" element={<Navigate to="/dashboard/admin/users" replace />} />
            <Route path="admin/users" element={lead('users.manage')(<Users />)} />
            <Route path="admin/roles" element={lead('permissions.view')(<Roles />)} />
            <Route path="admin/settings" element={<Navigate to="/dashboard/settings" replace />} />
            <Route path="admin/logs" element={<Navigate to="/dashboard/admin/logs/activity" replace />} />
            <Route path="admin/logs/:tab" element={auditor('audit.view')(<AuditLogs />)} />
            {/* Purane links */}
            <Route path="admin/activity" element={<Navigate to="/dashboard/admin/logs/activity" replace />} />
            <Route path="admin/authentication" element={<Navigate to="/dashboard/admin/logs/sign-ins" replace />} />
            <Route path="admin/failures" element={<Navigate to="/dashboard/admin/logs/failed" replace />} />
            <Route path="audit" element={<Navigate to="/dashboard/admin/logs/activity" replace />} />
            <Route path="threats" element={<Navigate to="/dashboard/incidents/alert" replace />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>

        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </Suspense>
  )
}
