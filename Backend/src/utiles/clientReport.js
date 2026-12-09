// Client report: chune hue cases se ek proper written document.
//
// Do hisse:
//   1. reportDraft(tickets)  -> drawer ki shuruaati values (jo DB mein pehle se hai)
//   2. clientReportExport()  -> woh values + analyst ki editing se PDF / Word / CSV
//
// Har section optional hai: jo khali chhod diya usay document mein jagah nahi milti.
import {
  BRAND,
  SEVERITIES,
  SEVERITY_COLOR,
  dateFormatter,
  preparedByOf,
} from "./reportDocument.js";
import { toCsv } from "./reportModels.js";

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
const fmtNum = (n) => Number(n || 0).toLocaleString("en-US");
const oneLine = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

export const CLASSIFICATIONS = ["Confidential", "Internal", "Client confidential", "Public", "Restricted"];
// Client report mein har case ke woh text hisse jo analyst badal sakta hai
const CASE_TEXT_KEYS = ["title", "description", "analysisSummary", "remediation", "implementedRemediation"];
const STAGE_LABEL = { investigation: "Investigation", incident: "Incident" };

const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/* ------------------------------------------------------------------ */
/* 1. Pre-fill                                                         */
/* ------------------------------------------------------------------ */

/**
 * Selected cases ki asli values: drawer inhi se bharta hai.
 * `period` = cases ki tareekhon ka sab se chhota / bara din.
 */
export function reportDraft(tickets = [], user) {
  const dates = tickets.map((t) => new Date(t.createdAt)).filter((d) => !Number.isNaN(d.getTime()));
  const from = dates.length ? new Date(Math.min(...dates)) : null;
  const to = dates.length ? new Date(Math.max(...dates)) : null;
  const isoDay = (d) => (d ? d.toISOString().slice(0, 10) : "");

  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  for (const t of tickets) if (counts[t.severity] !== undefined) counts[t.severity] += 1;

  return {
    // Cover
    title: "Security incident report",
    client: "",
    engagement: "",
    reference: "",
    periodFrom: isoDay(from),
    periodTo: isoDay(to),
    classification: "Confidential",
    preparedBy: user?.name || "",
    reviewedBy: "",
    approvedBy: "",

    // Written sections
    summary: "",
    scope: "",
    methodology: "",
    recommendations: "",
    conclusion: "",

    // Letters jo report ke shuru mein chhapti hain (counters auto, magar likhi ja sakti hain)
    severityCounts: counts,
    cases: tickets.map((t) => ({
      ticketCode: t.ticketCode,
      title: t.title,
      stage: STAGE_LABEL[t.stage] || "Investigation",
      category: t.category || "Other",
      severity: t.severity || "Medium",
      status: t.status || "Open",
      assignee: t.assignedTo?.name || "Unassigned",
      createdAt: t.createdAt,
      description: clean(t.description, 10000),
      analysisSummary: clean(t.analysisSummary, 10000),
      remediation: clean(t.remediation, 10000),
      implementedRemediation: clean(t.implementedRemediation, 10000),
      alertCount: t.alertCount || 1,
      sourceIps: (t.sourceIps || []).slice(0, 20),
    })),
  };
}

/* ------------------------------------------------------------------ */
/* 2. Validation (server par dobara, frontend par pehle)               */
/* ------------------------------------------------------------------ */

const LIMITS = {
  title: 160, client: 120, engagement: 160, reference: 80, classification: 40,
  preparedBy: 80, reviewedBy: 80, approvedBy: 80,
  summary: 8000, scope: 8000, methodology: 8000, recommendations: 8000, conclusion: 4000,
  description: 10000, analysisSummary: 10000, remediation: 10000, implementedRemediation: 10000,
};

/**
 * Body ko saaf karta hai. Returns { value, errors }.
 * Cases ke liye sirf ticketCode mangte hain; baqi values DB se *fresh* li jaati hain
 * taake report mein wohi likha jaye jo abhi system mein hai.
 */
export function validateClientReport(body = {}) {
  const errors = [];
  const source = body.report && typeof body.report === "object" ? body.report : body;
  const out = {};

  for (const key of ["title", "client", "engagement", "reference", "classification", "preparedBy", "reviewedBy", "approvedBy",
    "summary", "scope", "methodology", "recommendations", "conclusion"]) {
    out[key] = clean(source[key], LIMITS[key] || 4000);
  }
  if (!out.title) errors.push("Give the report a title.");
  if (!out.classification) out.classification = "Confidential";
  out.periodFrom = clean(source.periodFrom, 10);
  out.periodTo = clean(source.periodTo, 10);
  for (const key of ["periodFrom", "periodTo"]) {
    if (out[key] && !/^\d{4}-\d{2}-\d{2}$/.test(out[key])) errors.push("Reporting period must be a date (YYYY-MM-DD).");
  }

  // Cases: analyst case text bhi badal sakta hai (client ke liye likha gaya).
  // Jo key body mein aayi hai wohi jeetegi — khali string bhi "jaan boojh kar khali kiya"
  // hai, is liye us section ko report se hata diya jata hai (case wali value wapas nahi aati).
  const cases = Array.isArray(source.cases) ? source.cases : [];
  if (!cases.length) errors.push("Select at least one case for the report.");
  if (cases.length > 100) errors.push("A report can cover at most 100 cases. Generate two reports instead.");

  out.cases = cases.slice(0, 100).map((c, i) => {
    const code = clean(c?.ticketCode, 60);
    if (!code) errors.push(`Case ${i + 1} is missing its case ID.`);
    const editable = {};
    for (const key of CASE_TEXT_KEYS) {
      if (typeof c?.[key] === "string") editable[key] = clean(c[key], LIMITS[key]);
    }
    return { ticketCode: code, ...editable };
  });

  return { value: out, errors, format: body.format };
}

/* ------------------------------------------------------------------ */
/* 3. The document                                                    */
/* ------------------------------------------------------------------ */

const periodText = (report, fmt) => {
  const from = report.periodFrom ? fmt.date(report.periodFrom) : "";
  const to = report.periodTo ? fmt.date(report.periodTo) : "";
  if (from && to) return `${from} to ${to}`;
  return from || to || "";
};

/**
 * @param tickets DB se aaye hue tickets (lean, populate assignedTo)
 * @param report  validateClientReport ka value
 */
export function clientReportExport({ tickets, report, user, tz }) {
  const fmt = dateFormatter(tz);
  const period = periodText(report, fmt);

  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  tickets.forEach((t) => {
    if (counts[t.severity] !== undefined) counts[t.severity] += 1;
  });
  const resolved = tickets.filter((t) => ["Resolved", "Closed"].includes(t.status)).length;
  const byStage = tickets.reduce((m, t) => ({ ...m, [STAGE_LABEL[t.stage] || "Investigation"]: (m[STAGE_LABEL[t.stage] || "Investigation"] || 0) + 1 }), {});

  const meta = [
    report.client && `Prepared for ${report.client}`,
    period && `Reporting period ${period}`,
    report.engagement && `Engagement ${report.engagement}`,
    report.reference && `Reference ${report.reference}`,
  ].filter(Boolean);

  /* ---- page 1: cover ---- */
  const coverRows = [
    ["Report title", report.title],
    ["Client", report.client || "—"],
    ["Engagement", report.engagement || "—"],
    ["Reference", report.reference || "—"],
    ["Reporting period", period || "—"],
    ["Classification", report.classification],
    ["Prepared by", report.preparedBy || preparedByOf(user)],
    ["Reviewed by", report.reviewedBy || "—"],
    ["Approved by", report.approvedBy || "—"],
    ["Generated", fmt.now()],
    ["Cases covered", fmtNum(tickets.length)],
  ].map(([label, value]) => ({ label, value }));

  const blocks = [{ type: "details", heading: "Report details", items: coverRows }];

  if (report.summary) blocks.push({ type: "text", heading: "Executive summary", text: report.summary });
  if (report.scope) blocks.push({ type: "text", heading: "Scope", text: report.scope });
  if (report.methodology) blocks.push({ type: "text", heading: "Methodology", text: report.methodology });

  /* ---- overview table ---- */
  blocks.push({
    type: "table",
    keep: true,
    heading: "Cases at a glance",
    empty: "No cases in this report.",
    columns: [
      { key: "code", label: "Case ID", width: 110, kind: "mono" },
      { key: "title", label: "Subject", width: 300, lines: 2 },
      { key: "type", label: "Type", width: 86 },
      { key: "category", label: "Category", width: 96 },
      { key: "severity", label: "Severity", width: 78, kind: "severity" },
      { key: "status", label: "Status", width: 76 },
    ],
    rows: tickets.map((t) => ({
      code: t.ticketCode,
      title: t.title,
      type: STAGE_LABEL[t.stage] || "Investigation",
      category: t.category || "Other",
      severity: t.severity || "Medium",
      status: t.status || "Open",
    })),
  });

  if (Object.keys(byStage).length > 1 || resolved) {
    blocks.push({
      type: "table",
      heading: "Breakdown",
      columns: [
        { key: "name", label: "Measure", width: 380, bold: true },
        { key: "value", label: "Cases", width: 120, align: "right" },
        { key: "share", label: "Share of the report", width: 270, kind: "bar" },
      ],
      rows: [
        ...Object.entries(byStage).map(([name, n]) => ({ name, value: fmtNum(n), share: { value: n / tickets.length, color: BRAND.colors.brand } })),
        { name: "Resolved or closed", value: fmtNum(resolved), share: { value: tickets.length ? resolved / tickets.length : 0, color: SEVERITY_COLOR.Low } },
      ],
    });
  }

  /* ---- per-case findings ---- */
  tickets.forEach((t) => {
    const editable = report.cases.find((c) => c.ticketCode === t.ticketCode) || {};
    // Key aayi hai to wohi final hai (khali = report se hata do); warna case ki value
    const text = (key) => (typeof editable[key] === "string" ? editable[key] : t[key] || "");

    const heading = text("title") || t.title;
    blocks.push({
      type: "details",
      keep: true,
      heading: `${t.ticketCode} · ${heading}`,
      items: [
        { label: "Type", value: STAGE_LABEL[t.stage] || "Investigation" },
        { label: "Category", value: t.category || "Other" },
        { label: "Severity", value: t.severity || "Medium", kind: "severity" },
        { label: "Status", value: t.status || "Open" },
        { label: "Assigned to", value: t.assignedTo?.name || "Unassigned" },
        { label: "Opened", value: fmt.dateTime(t.createdAt) },
        { label: "Last update", value: fmt.dateTime(t.updatedAt) },
        t.alertCount > 1 && { label: "Grouped alerts", value: `${t.alertCount} alerts` },
        t.sourceIps?.length && { label: "Source IPs", value: t.sourceIps.join(", "), kind: "mono" },
      ].filter(Boolean),
    });
    // Client report sirf wohi dikhata hai jo likha gaya hai: khali sections chhap nahi rahe.
    const sections = [
      ["What happened", text("description")],
      ["Analysis", text("analysisSummary")],
      ["Remediation", text("remediation")],
      ["Implemented", text("implementedRemediation")],
    ].filter(([, body]) => oneLine(body));
    if (!sections.length) {
      blocks.push({ type: "text", text: "Findings for this case are not written up yet." });
    }
    for (const [heading, body] of sections) blocks.push({ type: "text", heading, text: body });
  });

  if (report.recommendations) blocks.push({ type: "text", heading: "Recommendations", text: report.recommendations });
  if (report.conclusion) blocks.push({ type: "text", heading: "Conclusion", text: report.conclusion });

  /* ---- sign-off ---- */
  blocks.push({
    type: "table",
    keep: true,
    heading: "Sign-off",
    columns: [
      { key: "role", label: "Role", width: 200, bold: true },
      { key: "name", label: "Name", width: 300 },
      { key: "date", label: "Date", width: 270 },
    ],
    rows: [
      { role: "Prepared by", name: report.preparedBy || preparedByOf(user), date: fmt.date(new Date()) },
      { role: "Reviewed by", name: report.reviewedBy || "—", date: report.reviewedBy ? fmt.date(new Date()) : "" },
      { role: "Approved by", name: report.approvedBy || "—", date: report.approvedBy ? fmt.date(new Date()) : "" },
    ],
  });

  const doc = {
    title: report.title,
    subtitle: meta.length ? meta.join("  ·  ") : undefined,
    generated: fmt.now(),
    preparedBy: report.preparedBy || preparedByOf(user),
    tiles: [
      { label: "Cases", value: fmtNum(tickets.length), color: BRAND.colors.brand },
      ...SEVERITIES.map((s) => ({ label: s, value: fmtNum(counts[s]), color: SEVERITY_COLOR[s] })),
    ],
    blocks,
  };

  /* ---- CSV: ek row per case, cover ki values har row mein ---- */
  const csv = () =>
    toCsv([
      ["Case ID", "Subject", "Type", "Category", "Severity", "Status", "Assigned to", "Opened (UTC)", "Last update (UTC)", "Alerts", "Source IPs", "What happened", "Analysis", "Remediation", "Implemented"],
      ...tickets.map((t) => {
        const editable = report.cases.find((c) => c.ticketCode === t.ticketCode) || {};
        const text = (key) => (typeof editable[key] === "string" ? editable[key] : t[key] || "");
        return [
          t.ticketCode, t.title, STAGE_LABEL[t.stage] || "Investigation", t.category || "Other",
          t.severity || "", t.status || "", t.assignedTo?.name || "",
          new Date(t.createdAt).toISOString(), new Date(t.updatedAt).toISOString(),
          t.alertCount || 1, (t.sourceIps || []).join(" "),
          text("description"), text("analysisSummary"), text("remediation"), text("implementedRemediation"),
        ];
      }),
    ]);

  return { doc, csv, meta: { client: report.client, classification: report.classification, cases: tickets.length } };
}

export const CLIENT_EXPORT_FORMATS = ["pdf", "docx", "csv"];
