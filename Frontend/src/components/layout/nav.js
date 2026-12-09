import {
  HiOutlineSquares2X2,
  HiOutlineBriefcase,
  HiOutlineShieldExclamation,
  HiOutlineGlobeAlt,
  HiOutlinePuzzlePiece,
  HiOutlineChartBar,
  HiOutlineCog6Tooth,
  HiOutlineUsers,
  HiOutlineKey,
  HiOutlineAdjustmentsHorizontal,
  HiOutlineClipboardDocumentList,
} from 'react-icons/hi2'
import { AUDIT_VIEW_ROLES, hasRole, LEAD_ROLES, ROLES, SOC_STAFF_ROLES } from '../../constant/roles'

// Sidebar ki ek hi list. `roles` = page ka basic dawa (route bhi yahi check karta hai),
// `feature` = Role permissions page se band/chalu hone wala switch.
const NAV_ITEMS = [
  { to: '/dashboard', label: 'My dashboard', icon: HiOutlineSquares2X2, roles: SOC_STAFF_ROLES, feature: 'dashboard.view', end: true },
  { to: '/dashboard/cases', label: 'Cases', icon: HiOutlineBriefcase, roles: [...SOC_STAFF_ROLES, ROLES.EMPLOYEE], feature: 'cases.view' },
  { to: '/dashboard/incidents', label: 'Incident management', icon: HiOutlineShieldExclamation, roles: SOC_STAFF_ROLES, feature: 'incidents.view' },
  { to: '/dashboard/threat-intel', label: 'Threat intelligence', icon: HiOutlineGlobeAlt, roles: SOC_STAFF_ROLES, feature: 'threatIntel.view' },
  { to: '/dashboard/integrations', label: 'Integrations', icon: HiOutlinePuzzlePiece, roles: SOC_STAFF_ROLES, feature: 'integrations.view' },
  { to: '/dashboard/reports', label: 'Reports', icon: HiOutlineChartBar, roles: SOC_STAFF_ROLES, feature: 'reports.view' },
  // Sab roles ke liye: app ki apni settings (feature switch nahi)
  { to: '/dashboard/settings', label: 'Settings', icon: HiOutlineAdjustmentsHorizontal },
  {
    to: '/dashboard/admin',
    label: 'Administration',
    icon: HiOutlineCog6Tooth,
    roles: LEAD_ROLES,
    // Har ek alag page hai (App.jsx); sidebar mein group ki tarah
    children: [
      { to: '/dashboard/admin/users', label: 'Users', icon: HiOutlineUsers, roles: LEAD_ROLES, feature: 'users.manage' },
      { to: '/dashboard/admin/roles', label: 'Roles and permissions', icon: HiOutlineKey, roles: LEAD_ROLES, feature: 'permissions.view' },
      { to: '/dashboard/admin/logs', label: 'Audit logs', icon: HiOutlineClipboardDocumentList, roles: AUDIT_VIEW_ROLES, feature: 'audit.view' },
    ],
  },
]

/** Sidebar ke liye: role + feature dono dekh kar list. */
export function navItemsFor(user, can) {
  return NAV_ITEMS.map((item) => {
    if (!item.children) return { ...item, visible: hasRole(user, item.roles) && can(item.feature) }
    const children = item.children.filter((c) => hasRole(user, c.roles) && can(c.feature))
    return { ...item, children, visible: hasRole(user, item.roles) && children.length > 0 }
  }).filter((item) => item.visible)
}
