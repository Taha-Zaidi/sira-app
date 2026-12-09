// Turns database records into SIRA document descriptions (see reportDocument.js)
// and matching CSV text. Each export keeps PDF, Word and CSV in step.
import {
  SEVERITIES,
  SEVERITY_COLOR,
  STATUS_COLOR,
  BRAND,
  dateFormatter,
  levelToSeverity,
  preparedByOf,
} from "./reportDocument.js";
import { extractSourceIp } from "./enrichment/ip.js";

/* ---------- shared helpers ---------- */

// Spreadsheet-safe CSV cell (blocks =, +, -, @ formula injection).
export const csvCell = (value) => {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
export const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n");

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
const fmtNum = (n) => Number(n || 0).toLocaleString("en-US");

const severityTiles = (counts, total, totalLabel) => [
  { label: totalLabel, value: fmtNum(total), color: BRAND.colors.brand },
  ...SEVERITIES.map((s) => ({ label: s, value: fmtNum(counts[s]), color: SEVERITY_COLOR[s] })),
];

const truncatedNotice = (count, limit, noun) =>
  limit && count >= limit ? `Only the first ${limit} ${noun} are included. Narrow the filters to export the rest.` : undefined;

function describeFilters(query, labels) {
  const parts = [];
  for (const [key, def] of Object.entries(labels)) {
    const value = query[key];
    if (value === undefined || value === "" || value === "all") continue;
    parts.push(`${def._}: ${def[value] || value}`);
  }
  if (query.from || query.to) parts.push(`Date: ${query.from || "start"} to ${query.to || "today"}`);
  return parts;
}

/* ================================================================== */
/* Cases                                                               */
/* ================================================================== */

const CASE_FILTERS = {
  source: { _: "Source", wazuh: "Wazuh", manual: "Manual", threat_intel: "Threat intel" },
  status: { _: "Status", active: "Active", closed: "Finished" },
  severity: { _: "Severity" },
  stage: { _: "Type", investigation: "Investigation", incident: "Incident" },
  category: { _: "Category" },
  assignedTo: { _: "Assigned", me: "Me" },
  unassigned: { _: "Assigned", true: "Unassigned" },
  q: { _: "Search" },
};

export function casesExport({ tickets, query = {}, user, tz, limit }) {
  const fmt = dateFormatter(tz);
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  const rows = tickets.map((t) => {
    if (counts[t.severity] !== undefined) counts[t.severity] += 1;
    return {
      code: t.ticketCode || "",
      title: t.title || "",
      stage: cap(t.stage || "investigation"),
      category: t.category || "Other",
      severity: t.severity || "",
      status: t.status || "",
      assignee: t.assignedTo?.name || "Unassigned",
      created: fmt.date(t.createdAt),
    };
  });

  return {
    doc: {
      title: "Case report",
      generated: fmt.now(),
      preparedBy: preparedByOf(user),
      filters: describeFilters(query, CASE_FILTERS),
      tiles: severityTiles(counts, rows.length, "Total cases"),
      notice: truncatedNotice(rows.length, limit, "cases"),
      blocks: [
        {
          type: "table",
          empty: "No cases match these filters.",
          columns: [
            { key: "code", label: "Case ID", width: 112, kind: "mono" },
            { key: "title", label: "Subject", width: 236, lines: 2 },
            { key: "stage", label: "Type", width: 72 },
            { key: "category", label: "Category", width: 82 },
            { key: "severity", label: "Severity", width: 60, kind: "severity" },
            { key: "status", label: "Status", width: 66 },
            { key: "assignee", label: "Assigned to", width: 76 },
            { key: "created", label: "Created", width: 66 },
          ],
          rows,
        },
      ],
    },
    csv: () =>
      toCsv([
        ["Ticket", "Title", "Stage", "Category", "Severity", "Priority", "Status", "Source", "Assigned to", "Alerts", "Source IPs", "Created (UTC)", "Updated (UTC)"],
        ...tickets.map((t) => [
          t.ticketCode, t.title, t.stage || "investigation", t.category || "Other", t.severity,
          t.priority || "", t.status, t.source || "manual", t.assignedTo?.name || "",
          t.alertCount || 1, (t.sourceIps || []).join(" "),
          new Date(t.createdAt).toISOString(), new Date(t.updatedAt).toISOString(),
        ]),
      ]),
  };
}

/* ================================================================== */
/* Alerts (list)                                                       */
/* ================================================================== */

const ALERT_FILTERS = {
  source: { _: "Source", wazuh: "Wazuh", threat_intel: "Threat intel" },
  severity: { _: "Severity" },
  ticketed: { _: "Case", true: "Has a case", false: "No case yet" },
  agentName: { _: "Agent" },
  ruleId: { _: "Rule" },
  q: { _: "Search" },
};

const srcIpOf = (a) => extractSourceIp(a.rawAlert) || "";
const sourceLabel = (a) => (a.source === "threat_intel" ? `Threat intel${a.intelProvider ? ` (${a.intelProvider})` : ""}` : "Wazuh");

export function alertsExport({ alerts, query = {}, selected = 0, user, tz, limit }) {
  const fmt = dateFormatter(tz);
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  const rows = alerts.map((a) => {
    const severity = levelToSeverity(a.ruleLevel);
    counts[severity] += 1;
    return {
      time: fmt.dateTime(a.timestamp),
      alert: a.ruleDescription || "",
      rule: a.ruleId || "",
      level: String(a.ruleLevel ?? ""),
      severity,
      agent: a.agentName || "",
      srcip: srcIpOf(a) || "",
      case: a.ticketRef?.ticketCode || "",
    };
  });

  return {
    doc: {
      title: "Alert report",
      subtitle: selected ? `${selected} selected alert${selected === 1 ? "" : "s"}` : undefined,
      generated: fmt.now(),
      preparedBy: preparedByOf(user),
      filters: selected ? [`Selected by hand: ${selected} alert${selected === 1 ? "" : "s"}`] : describeFilters(query, ALERT_FILTERS),
      tiles: severityTiles(counts, rows.length, "Total alerts"),
      notice: truncatedNotice(rows.length, limit, "alerts"),
      blocks: [
        {
          type: "table",
          empty: "No alerts match these filters.",
          columns: [
            { key: "time", label: "Time", width: 96 },
            { key: "alert", label: "Alert", width: 250, lines: 2 },
            { key: "rule", label: "Rule", width: 46, kind: "mono" },
            { key: "level", label: "Level", width: 38, align: "right" },
            { key: "severity", label: "Severity", width: 62, kind: "severity" },
            { key: "agent", label: "Agent", width: 86 },
            { key: "srcip", label: "Source IP", width: 86, kind: "mono" },
            { key: "case", label: "Case", width: 106, kind: "mono" },
          ],
          rows,
        },
      ],
    },
    csv: () =>
      toCsv([
        ["Time (UTC)", "Alert", "Rule ID", "Level", "Severity", "Agent", "Agent ID", "Source IP", "Source", "Case", "Case status", "Wazuh alert ID"],
        ...alerts.map((a) => [
          new Date(a.timestamp).toISOString(), a.ruleDescription, a.ruleId, a.ruleLevel, levelToSeverity(a.ruleLevel),
          a.agentName, a.agentId, srcIpOf(a), sourceLabel(a), a.ticketRef?.ticketCode || "",
          a.ticketRef?.status || "", a.wazuhAlertId || "",
        ]),
      ]),
  };
}

/* ================================================================== */
/* One alert (detail)                                                  */
/* ================================================================== */

const list = (v) => (Array.isArray(v) ? v.filter(Boolean).join(", ") : v || "");

export function alertDetailExport({ alert, ticket, user, tz }) {
  const fmt = dateFormatter(tz);
  const raw = alert.rawAlert || {};
  const rule = raw.rule || {};
  const data = raw.data || {};
  const severity = levelToSeverity(alert.ruleLevel);

  const items = [
    { label: "Alert", value: alert.ruleDescription },
    { label: "Severity", value: severity, kind: "severity" },
    { label: "Rule", value: `${alert.ruleId} (level ${alert.ruleLevel})` },
    { label: "Time", value: fmt.dateTime(alert.timestamp) },
    { label: "Agent", value: `${alert.agentName}${alert.agentId ? ` (ID ${alert.agentId})` : ""}${raw.agent?.ip ? `, ${raw.agent.ip}` : ""}` },
    { label: "Source", value: sourceLabel(alert) },
    { label: "Source IP", value: extractSourceIp(raw), kind: "mono" },
    { label: "Destination", value: [data.dstip, data.dstport].filter(Boolean).join(":"), kind: "mono" },
    { label: "User", value: data.srcuser || data.dstuser || data.win?.eventdata?.targetUserName },
    { label: "Location", value: raw.location, kind: "mono" },
    { label: "Rule groups", value: list(rule.groups) },
    { label: "MITRE ATT&CK", value: [list(rule.mitre?.id), list(rule.mitre?.tactic), list(rule.mitre?.technique)].filter(Boolean).join(" | ") },
    { label: "Compliance", value: ["pci_dss", "gdpr", "hipaa", "nist_800_53"].map((k) => (rule[k] ? `${k.toUpperCase()} ${list(rule[k])}` : "")).filter(Boolean).join("; ") },
    { label: "Linked case", value: ticket ? `${ticket.ticketCode} (${ticket.status}, ${ticket.severity}${ticket.alertCount > 1 ? `, ${ticket.alertCount} alerts grouped` : ""})` : "No case yet" },
    { label: "Wazuh alert ID", value: alert.wazuhAlertId, kind: "mono" },
  ].filter((i) => i.value !== undefined && i.value !== null && String(i.value).trim() !== "");

  const blocks = [{ type: "details", heading: "Summary", items }];
  if (raw.full_log) blocks.push({ type: "code", heading: "Full log", text: String(raw.full_log) });
  const json = JSON.stringify(raw, null, 2);
  blocks.push({ type: "code", heading: "Raw alert (JSON)", text: json.length > 20000 ? `${json.slice(0, 20000)}\n... cut at 20,000 characters` : json });

  return {
    doc: {
      title: "Alert detail",
      subtitle: `Rule ${alert.ruleId} on ${alert.agentName}`,
      generated: fmt.now(),
      preparedBy: preparedByOf(user),
      tiles: [
        { label: "Severity", value: severity, color: SEVERITY_COLOR[severity] },
        { label: "Rule level", value: String(alert.ruleLevel), color: SEVERITY_COLOR[severity] },
        { label: "Agent", value: alert.agentName, color: BRAND.colors.brand },
        { label: "Case", value: ticket?.ticketCode ? ticket.status : "None", color: ticket ? STATUS_COLOR[ticket.status] || BRAND.colors.brand : BRAND.colors.line },
      ],
      blocks,
    },
  };
}

/* ================================================================== */
/* Activity summary (Reports page)                                     */
/* ================================================================== */

const ROLE_LABEL = { SuperAdmin: "Super admin", SOCLead: "SOC lead", SOCAnalyst: "SOC analyst", Employee: "Employee" };
const PERIOD_LABEL = { 1: "Last 24 hours", 7: "Last 7 days", 30: "Last 30 days", 90: "Last 90 days" };

export function summaryExport({ report: r, user, tz }) {
  const fmt = dateFormatter(tz);
  const days = r.period.days;
  const alertTotal = r.alerts.total || 0;
  const sumStatus = Object.values(r.tickets.byStatus).reduce((s, n) => s + n, 0);
  const maxRule = Math.max(1, ...r.alerts.topRules.map((x) => x.count));
  const maxAgent = Math.max(1, ...r.alerts.topAgents.map((x) => x.count));
  const share = (n, total, color) => ({ value: total ? n / total : 0, color });

  const doc = {
    title: "SOC activity report",
    subtitle: `${PERIOD_LABEL[days] || `Last ${days} days`}: ${fmt.date(r.period.from)} to ${fmt.date(r.period.to)}`,
    generated: fmt.now(),
    preparedBy: preparedByOf(user),
    tiles: [
      { label: "Alerts received", value: fmtNum(alertTotal), color: BRAND.colors.brand },
      { label: "Cases created", value: fmtNum(r.tickets.created), color: BRAND.colors.brand },
      { label: "Cases resolved", value: fmtNum(r.tickets.resolved), color: SEVERITY_COLOR.Low, hint: r.tickets.avgResolutionHours != null ? `${r.tickets.avgResolutionHours} h avg` : undefined },
      { label: "Open backlog", value: fmtNum(r.tickets.openBacklog), color: SEVERITY_COLOR.High, hint: `${fmtNum(r.tickets.unassignedOpen)} unassigned` },
    ],
    blocks: [
      {
        type: "table",
        heading: "Alerts by severity",
        columns: [
          { key: "name", label: "Severity", width: 140, kind: "severity" },
          { key: "count", label: "Alerts", width: 100, align: "right" },
          { key: "share", label: "Share of all alerts", width: 530, kind: "bar" },
        ],
        rows: SEVERITIES.map((s) => ({ name: s, count: fmtNum(r.alerts.bySeverity[s]), share: share(r.alerts.bySeverity[s] || 0, alertTotal, SEVERITY_COLOR[s]) })),
      },
      {
        type: "table",
        heading: "Cases by status (created in period)",
        columns: [
          { key: "name", label: "Status", width: 140, bold: true },
          { key: "count", label: "Cases", width: 100, align: "right" },
          { key: "share", label: "Share", width: 530, kind: "bar" },
        ],
        rows: Object.entries(r.tickets.byStatus).map(([s, n]) => ({ name: s, count: fmtNum(n), share: share(n, sumStatus, STATUS_COLOR[s]) })),
      },
      {
        type: "table",
        heading: "Top rules",
        empty: "No alerts in this period.",
        columns: [
          { key: "rule", label: "Rule", width: 60, kind: "mono" },
          { key: "name", label: "Description", width: 330, lines: 2 },
          { key: "severity", label: "Highest severity", width: 110, kind: "severity" },
          { key: "count", label: "Alerts", width: 70, align: "right" },
          { key: "bar", label: "Compared with top rule", width: 200, kind: "bar" },
        ],
        rows: r.alerts.topRules.map((x) => {
          const sev = levelToSeverity(x.maxLevel);
          return { rule: x.ruleId, name: x.description, severity: sev, count: fmtNum(x.count), bar: share(x.count, maxRule, SEVERITY_COLOR[sev]) };
        }),
      },
      {
        type: "table",
        heading: "Top agents",
        empty: "No alerts in this period.",
        columns: [
          { key: "name", label: "Agent", width: 250, bold: true },
          { key: "severity", label: "Highest severity", width: 140, kind: "severity" },
          { key: "count", label: "Alerts", width: 80, align: "right" },
          { key: "bar", label: "Compared with top agent", width: 300, kind: "bar" },
        ],
        rows: r.alerts.topAgents.map((x) => {
          const sev = levelToSeverity(x.maxLevel);
          return { name: x.name, severity: sev, count: fmtNum(x.count), bar: share(x.count, maxAgent, SEVERITY_COLOR[sev]) };
        }),
      },
      {
        type: "table",
        heading: "Team workload",
        empty: "No cases are assigned yet.",
        columns: [
          { key: "name", label: "Analyst", width: 300, bold: true },
          { key: "role", label: "Role", width: 220 },
          { key: "open", label: "Open", width: 125, align: "right" },
          { key: "resolved", label: "Resolved", width: 125, align: "right" },
        ],
        rows: r.workload.map((w) => ({ name: w.name, role: ROLE_LABEL[w.role] || w.role, open: fmtNum(w.open), resolved: fmtNum(w.resolved) })),
      },
    ],
  };

  const csv = () => {
    const rows = [["Section", "Item", "Value"]];
    rows.push(["Period", "From", new Date(r.period.from).toISOString()], ["Period", "To", new Date(r.period.to).toISOString()]);
    rows.push(["Alerts", "Total", alertTotal]);
    SEVERITIES.forEach((s) => rows.push(["Alerts by severity", s, r.alerts.bySeverity[s] || 0]));
    rows.push(["Cases", "Created", r.tickets.created], ["Cases", "Resolved", r.tickets.resolved]);
    rows.push(["Cases", "Average hours to resolve", r.tickets.avgResolutionHours ?? ""]);
    rows.push(["Cases", "Open backlog", r.tickets.openBacklog], ["Cases", "Unassigned open", r.tickets.unassignedOpen]);
    Object.entries(r.tickets.byStatus).forEach(([s, n]) => rows.push(["Cases by status", s, n]));
    r.alerts.topRules.forEach((x) => rows.push(["Top rules", `${x.ruleId} ${x.description}`, x.count]));
    r.alerts.topAgents.forEach((x) => rows.push(["Top agents", x.name, x.count]));
    r.workload.forEach((w) => rows.push(["Workload (open / resolved)", w.name, `${w.open} / ${w.resolved}`]));
    return toCsv(rows);
  };

  return { doc, csv };
}
