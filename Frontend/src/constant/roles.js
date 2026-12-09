export const ROLES = Object.freeze({
  SUPER_ADMIN: 'SuperAdmin',
  SOC_LEAD: 'SOCLead',
  SOC_ANALYST: 'SOCAnalyst',
  EMPLOYEE: 'Employee',
})

export const ROLE_LABELS = Object.freeze({
  [ROLES.SUPER_ADMIN]: 'Super admin',
  [ROLES.SOC_LEAD]: 'SOC lead',
  [ROLES.SOC_ANALYST]: 'SOC analyst',
  [ROLES.EMPLOYEE]: 'Employee',
})

export const SOC_STAFF_ROLES = Object.freeze([ROLES.SUPER_ADMIN, ROLES.SOC_LEAD, ROLES.SOC_ANALYST])
export const LEAD_ROLES = Object.freeze([ROLES.SUPER_ADMIN, ROLES.SOC_LEAD])
// Backend ke routes/audit.route.js ke sath match rakhein
export const AUDIT_VIEW_ROLES = Object.freeze([ROLES.SUPER_ADMIN])
// Naye user banate waqt (SuperAdmin .env se aata hai)
export const CREATABLE_ROLES = Object.freeze([ROLES.SOC_LEAD, ROLES.SOC_ANALYST, ROLES.EMPLOYEE])

export function hasRole(user, allowed = []) {
  if (!user?.role) return false
  return allowed.length === 0 || allowed.includes(user.role)
}

export function defaultRouteFor(role) {
  return role === ROLES.EMPLOYEE ? '/dashboard/cases' : '/dashboard'
}
