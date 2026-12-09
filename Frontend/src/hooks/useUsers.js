import { useApi } from './useApi'
import { authApi } from '../api/endpoints'
import { useAuth } from '../context/AuthContext'
import { hasRole, LEAD_ROLES, ROLES } from '../constant/roles'

// Assign karne layak log (sirf lead/admin ko list milti hai, baqi ko khali)
export function useAssignableUsers() {
  const { user } = useAuth()
  const canList = hasRole(user, LEAD_ROLES)
  const { data, loading } = useApi((signal) => authApi.listUsers(signal), [], { enabled: canList })
  const users = (data || []).filter((u) => u.isActive && [ROLES.SOC_ANALYST, ROLES.SOC_LEAD].includes(u.role))
  return { users, loading, canAssign: canList }
}
