// Ek hi jagah: kaunsa feature kya hai, aur har role ko by default milta hai.
//
// Role ke defaults = jo pehle authorizeRoles se hard-coded tha. SuperAdmin
// (env wala) ko hamesha sab kuch milta hai aur uske liye kuch set nahi hota.
//
// Permission doc mein sirf *tabdeeliyan* (allow / deny) save hoti hain, defaults
// nahi. Is liye naya feature add karne par purani settings apne aap sahi rehti hain.
import { ROLES } from "../models/users.model.js";

const { SUPER_ADMIN, SOC_LEAD, SOC_ANALYST, EMPLOYEE } = ROLES;

// Frontend ke src/constant/features.js se keys match honi chahiye.
export const FEATURES = Object.freeze([
  // ---- Monitoring ----
  {
    key: "dashboard.view",
    group: "Monitoring",
    label: "View dashboard and statistics",
    description: "The dashboard page, its charts and the counters behind them.",
    roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST],
  },
  {
    key: "alerts.view",
    group: "Monitoring",
    label: "View alerts and threat intel alerts",
    description: "The alerts list, a single alert's details and downloading alerts.",
    roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST],
  },
  {
    key: "incidents.view",
    group: "Monitoring",
    label: "Open incident management",
    description: "The Incident management page with its Alerts, Investigations and Incidents tabs.",
    roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST],
  },
  {
    key: "threatIntel.view",
    group: "Monitoring",
    label: "Threat intelligence lookups",
    description: "Looking up indicators and re-running enrichment on a case.",
    roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST],
  },
  {
    key: "integrations.view",
    group: "Monitoring",
    label: "View integrations",
    description: "The Integrations page and the health of the Wazuh and threat intel feeds.",
    roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST],
  },

  // ---- Cases ----
  {
    key: "cases.view",
    group: "Cases",
    label: "View cases",
    description: "The cases list and case pages. Employees only ever see their own cases.",
    roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST, EMPLOYEE],
  },
  {
    key: "cases.create",
    group: "Cases",
    label: "Create cases, investigations and incidents",
    description: "Opening a case by hand, or from one or more selected alerts.",
    roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST, EMPLOYEE],
  },
  {
    key: "cases.edit",
    group: "Cases",
    label: "Update cases",
    description: "Changing status, severity, priority, category, analysis and remediation.",
    roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST],
  },
  {
    key: "cases.assign",
    group: "Cases",
    label: "Assign cases and bulk-update status",
    description: "Assigning a case to an analyst and setting the status of many cases at once.",
    roles: [SUPER_ADMIN, SOC_LEAD],
  },
  {
    key: "cases.comment",
    group: "Cases",
    label: "Add notes to cases",
    description: "Writing notes on a case you can see.",
    roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST, EMPLOYEE],
  },
  {
    key: "cases.export",
    group: "Cases",
    label: "Export the case list",
    description: "Downloading the current case list as CSV, PDF or Word.",
    roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST],
  },
  {
    key: "cases.report",
    group: "Cases",
    label: "Generate client reports",
    description: "Building a written report for a client from selected cases, and downloading it.",
    roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST],
  },

  // ---- Reports ----
  {
    key: "reports.view",
    group: "Reports",
    label: "View SOC activity reports",
    description: "The Reports page with the period summary, top rules, top agents and workload.",
    roles: [SUPER_ADMIN, SOC_LEAD, SOC_ANALYST],
  },

  // ---- Administration ----
  {
    key: "users.manage",
    group: "Administration",
    label: "Manage users",
    description: "Adding people, turning accounts on and off.",
    roles: [SUPER_ADMIN, SOC_LEAD],
  },
  {
    key: "permissions.view",
    group: "Administration",
    label: "View roles and permissions",
    description: "Opening the Roles and permissions page.",
    roles: [SUPER_ADMIN, SOC_LEAD],
  },
  {
    key: "permissions.manage",
    group: "Administration",
    label: "Change roles and permissions",
    description: "Setting what each role can do.",
    roles: [SUPER_ADMIN],
  },
  {
    key: "audit.view",
    group: "Administration",
    label: "Audit and sign-in logs",
    description: "Reading the activity, sign-in and failure logs.",
    roles: [SUPER_ADMIN],
  },
]);

export const FEATURE_KEYS = Object.freeze(FEATURES.map((f) => f.key));
export const FEATURE_GROUPS = Object.freeze([...new Set(FEATURES.map((f) => f.group))]);

// Roles jo DB mein hote hain (SuperAdmin .env se aata hai, uska override nahi hota)
export const EDITABLE_ROLES = Object.freeze([SOC_LEAD, SOC_ANALYST, EMPLOYEE]);
export const ALL_ROLES = Object.freeze([SUPER_ADMIN, ...EDITABLE_ROLES]);

/** role -> default feature keys (SuperAdmin ko hamesha sab) */
export const DEFAULT_FEATURES_BY_ROLE = Object.freeze(
  Object.fromEntries(
    ALL_ROLES.map((role) => [
      role,
      role === SUPER_ADMIN ? FEATURE_KEYS.slice() : FEATURES.filter((f) => f.roles.includes(role)).map((f) => f.key),
    ])
  )
);

export const isFeatureKey = (key) => FEATURE_KEYS.includes(key);
