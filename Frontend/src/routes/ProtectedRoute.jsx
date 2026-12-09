import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { defaultRouteFor, hasRole, ROLES } from '../constant/roles'
import { PageLoader } from '../components/ui'

// Login zaroori; `roles` diye hon to sirf unhi ke liye.
// `feature` diya ho to Role permissions ka faisla bhi chalta hai (Super admin kabhi band nahi hota).
export default function ProtectedRoute({ roles = [], feature, children }) {
  const { user, isAuthenticated, loading, can } = useAuth()
  const location = useLocation()

  if (loading) return <PageLoader label="Checking your session" />
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />
  if (!hasRole(user, roles)) return <Navigate to={landingFor(user, can)} replace />
  if (feature && !can(feature)) return <Navigate to={landingFor(user, can)} replace />

  return children ?? <Outlet />
}

// Jahan bhejna hai: apna default page agar allowed ho, warna jo pehla page khula ho.
function landingFor(user, can) {
  const home = defaultRouteFor(user.role)
  const CANDIDATES = ['/dashboard', '/dashboard/cases', '/dashboard/incidents/alert', '/dashboard/reports', '/dashboard/admin/users']
  const allowed = {
    '/dashboard': 'dashboard.view',
    '/dashboard/cases': 'cases.view',
    '/dashboard/incidents/alert': 'incidents.view',
    '/dashboard/reports': 'reports.view',
    '/dashboard/admin/users': 'users.manage',
  }
  if (user?.role === ROLES.SUPER_ADMIN || can(allowed[home])) return home
  return CANDIDATES.find((path) => can(allowed[path])) || '/login'
}
