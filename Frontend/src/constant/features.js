// Backend ke src/constant/features.js ki mirror: keys, groups aur role defaults ek jaise.
// UI mein labels yahan se aate hain; asli faisla server karta hai (user.features).
import { ROLES } from './roles'

const { SUPER_ADMIN, SOC_LEAD, SOC_ANALYST, EMPLOYEE } = ROLES

export const FEATURES = [
  // Monitoring
  { key: 'dashboard.view', group: 'Monitoring', label: 'View dashboard and statistics', roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST] },
  { key: 'alerts.view', group: 'Monitoring', label: 'View alerts', roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST] },
  { key: 'incidents.view', group: 'Monitoring', label: 'Open incident management', roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST] },
  { key: 'threatIntel.view', group: 'Monitoring', label: 'Threat intelligence lookups', roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST] },
  { key: 'integrations.view', group: 'Monitoring', label: 'View integrations', roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST] },

  // Cases
  { key: 'cases.view', group: 'Cases', label: 'View cases', roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST, EMPLOYEE] },
  { key: 'cases.create', group: 'Cases', label: 'Create cases', roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST, EMPLOYEE] },
  { key: 'cases.edit', group: 'Cases', label: 'Update cases', roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST] },
  { key: 'cases.assign', group: 'Cases', label: 'Assign cases and bulk-update status', roles: [SUPER_ADMIN, SOC_LEAD] },
  { key: 'cases.comment', group: 'Cases', label: 'Add notes to cases', roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST, EMPLOYEE] },
  { key: 'cases.export', group: 'Cases', label: 'Export the case list', roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST] },
  { key: 'cases.report', group: 'Cases', label: 'Generate client reports', roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST] },

  // Reports
  { key: 'reports.view', group: 'Reports', label: 'View SOC activity reports', roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST] },

  // Administration
  { key: 'users.manage', group: 'Administration', label: 'Manage users', roles: [SUPER_ADMIN, SOC_LEAD] },
  { key: 'permissions.view', group: 'Administration', label: 'View roles and permissions', roles: [SUPER_ADMIN, SOC_LEAD] },
  { key: 'permissions.manage', group: 'Administration', label: 'Change roles and permissions', roles: [SUPER_ADMIN] },
  { key: 'audit.view', group: 'Administration', label: 'Audit and sign-in logs', roles: [SUPER_ADMIN] },
]

const FEATURE_KEYS = FEATURES.map((f) => f.key)
export const FEATURE_GROUPS = [...new Set(FEATURES.map((f) => f.group))]
export const EDITABLE_ROLES = [SOC_LEAD, SOC_ANALYST, EMPLOYEE]

/**
 * Login ke jawab mein `user.features` na ho (purana token / server purana) to
 * role ke defaults se kaam chala lo — UI khali na dikhe.
 */
const DEFAULTS_BY_ROLE = Object.fromEntries(
  [SUPER_ADMIN, ...EDITABLE_ROLES].map((role) => [
    role,
    role === SUPER_ADMIN ? FEATURE_KEYS : FEATURES.filter((f) => f.roles.includes(role)).map((f) => f.key),
  ])
)

export function fallbackFeatures(role) {
  return DEFAULTS_BY_ROLE[role] || []
}
