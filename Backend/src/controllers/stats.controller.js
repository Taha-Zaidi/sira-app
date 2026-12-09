import Alert from "../models/Alert.model.js";
import Ticket from "../models/ticket.model.js";
import User from "../models/users.model.js";
import { asyncHandler } from "../utiles/asyncHandler.js";
import { apiResponse } from "../utiles/apiResponse.js";
import { apiError } from "../utiles/apiError.js";
import { getReputationMap } from "../utiles/enrichment/service.js";
import { AUDIT_ACTIONS, logAudit } from "../utiles/audit.js";
import { exportFormatOf, sendExport, EXPORT_FORMATS } from "../utiles/reportDocument.js";
import { summaryExport } from "../utiles/reportModels.js";
import { getSettings } from "../utiles/settings.js";

const ALLOWED_DAYS = [1, 7, 30, 90];
const OPEN_STATUSES = ["Open", "In Progress"];
const RESOLVED_STATUSES = ["Resolved", "Closed"];

// Wazuh level -> severity (alert.controller ke mapSeverity jaisa)
const SEVERITY_BY_BOUNDARY = { 0: "Low", 6: "Medium", 9: "High", 12: "Critical" };
const LEVEL_BUCKETS = {
  $bucket: {
    groupBy: "$ruleLevel",
    boundaries: [0, 6, 9, 12, 1000],
    default: "other",
    output: { count: { $sum: 1 } },
  },
};

const emptySeverity = () => ({ Low: 0, Medium: 0, High: 0, Critical: 0 });

const parseDays = (value, fallback = 7) => {
  const n = Number(value);
  return ALLOWED_DAYS.includes(n) ? n : fallback;
};

const parseTimezone = (tz) => {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: String(tz) });
    return String(tz);
  } catch {
    return "UTC";
  }
};

const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

const severityFromBuckets = (rows = []) => {
  const out = emptySeverity();
  rows.forEach((r) => {
    const name = SEVERITY_BY_BOUNDARY[r._id] || "Low";
    out[name] += r.count;
  });
  return out;
};

const countOf = (facetRows) => facetRows?.[0]?.n || 0;

const groupTop = (idField, limit) => [
  {
    $group: {
      _id: idField,
      description: { $first: "$ruleDescription" },
      count: { $sum: 1 },
      maxLevel: { $max: "$ruleLevel" },
    },
  },
  { $sort: { count: -1, maxLevel: -1 } },
  { $limit: limit },
];

const SRC_IP_MATCH = { $match: { "rawAlert.data.srcip": { $type: "string" } } };

// GET /api/stats/threats?days=7&tz=Asia/Karachi (SOC roles)
export const getThreatStats = asyncHandler(async (req, res) => {
  const days = parseDays(req.query.days);
  const timezone = parseTimezone(req.query.tz);
  const from = daysAgo(days);

  const [result] = await Alert.aggregate([
    { $match: { timestamp: { $gte: from }, source: { $ne: "threat_intel" } } }, // sirf Wazuh alerts; TI alerts alag
    {
      $facet: {
        severity: [LEVEL_BUCKETS],
        timeline: [
          {
            $group: {
              _id: {
                $dateToString: { format: "%Y-%m-%d", date: "$timestamp", timezone },
              },
              total: { $sum: 1 },
              critical: { $sum: { $cond: [{ $gte: ["$ruleLevel", 12] }, 1, 0] } },
              high: {
                $sum: {
                  $cond: [
                    { $and: [{ $gte: ["$ruleLevel", 9] }, { $lt: ["$ruleLevel", 12] }] },
                    1,
                    0,
                  ],
                },
              },
            },
          },
          { $sort: { _id: 1 } },
        ],
        topRules: groupTop("$ruleId", 10),
        topAgents: [
          {
            $group: {
              _id: "$agentName",
              count: { $sum: 1 },
              maxLevel: { $max: "$ruleLevel" },
            },
          },
          { $sort: { count: -1, maxLevel: -1 } },
          { $limit: 10 },
        ],
        topSourceIps: [
          SRC_IP_MATCH,
          {
            $group: {
              _id: "$rawAlert.data.srcip",
              count: { $sum: 1 },
              maxLevel: { $max: "$ruleLevel" },
            },
          },
          { $sort: { count: -1, maxLevel: -1 } },
          { $limit: 10 },
        ],
        mitreTactics: [
          { $match: { "rawAlert.rule.mitre.tactic": { $type: "array" } } },
          { $unwind: "$rawAlert.rule.mitre.tactic" },
          { $group: { _id: "$rawAlert.rule.mitre.tactic", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 10 },
        ],
        mitreTechniques: [
          { $match: { "rawAlert.rule.mitre.technique": { $type: "array" } } },
          { $unwind: "$rawAlert.rule.mitre.technique" },
          { $group: { _id: "$rawAlert.rule.mitre.technique", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 10 },
        ],
        uniqueAgents: [{ $group: { _id: "$agentName" } }, { $count: "n" }],
        uniqueIps: [
          SRC_IP_MATCH,
          { $group: { _id: "$rawAlert.data.srcip" } },
          { $count: "n" },
        ],
      },
    },
  ]);

  const severity = severityFromBuckets(result.severity);
  const totalAlerts = Object.values(severity).reduce((a, b) => a + b, 0);

  const named = (rows) => rows.map((r) => ({ name: r._id, count: r.count }));
  // Top IPs ke saath cached reputation (naya API lookup nahi hota)
  const repMap = await getReputationMap(result.topSourceIps.map((r) => r._id));

  return res.status(200).json(
    new apiResponse(
      200,
      {
        period: { days, from, to: new Date(), timezone },
        summary: {
          totalAlerts,
          critical: severity.Critical,
          high: severity.High,
          medium: severity.Medium,
          low: severity.Low,
          uniqueAgents: countOf(result.uniqueAgents),
          uniqueSourceIps: countOf(result.uniqueIps),
        },
        severity: Object.entries(severity).map(([name, value]) => ({ name, value })),
        timeline: result.timeline.map((t) => ({
          date: t._id,
          total: t.total,
          critical: t.critical,
          high: t.high,
        })),
        topRules: result.topRules.map((r) => ({
          ruleId: r._id,
          description: r.description,
          count: r.count,
          maxLevel: r.maxLevel,
        })),
        topAgents: result.topAgents.map((r) => ({
          name: r._id,
          count: r.count,
          maxLevel: r.maxLevel,
        })),
        topSourceIps: result.topSourceIps.map((r) => ({
          name: r._id,
          count: r.count,
          maxLevel: r.maxLevel,
          reputation: repMap.get(r._id) || null,
        })),
        mitreTactics: named(result.mitreTactics),
        mitreTechniques: named(result.mitreTechniques),
      },
      "Threat statistics fetched successfully"
    )
  );
});

// Report ka data (JSON aur PDF/Word/CSV export dono isi se banate hain)
async function computeReportSummary(days) {
  const from = daysAgo(days);

  const [[alertAgg], [ticketAgg]] = await Promise.all([
    Alert.aggregate([
      { $match: { timestamp: { $gte: from } } },
      {
        $facet: {
          total: [{ $count: "n" }],
          severity: [LEVEL_BUCKETS],
          topRules: groupTop("$ruleId", 5),
          topAgents: [
            {
              $group: {
                _id: "$agentName",
                count: { $sum: 1 },
                maxLevel: { $max: "$ruleLevel" },
              },
            },
            { $sort: { count: -1, maxLevel: -1 } },
            { $limit: 5 },
          ],
        },
      },
    ]),
    Ticket.aggregate([
      {
        $facet: {
          created: [{ $match: { createdAt: { $gte: from } } }, { $count: "n" }],
          bySeverity: [
            { $match: { createdAt: { $gte: from } } },
            { $group: { _id: "$severity", count: { $sum: 1 } } },
          ],
          byStatus: [
            { $match: { createdAt: { $gte: from } } },
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          // Resolved/Closed ka alag timestamp nahi hai, isliye updatedAt ko resolve time maana hai
          resolved: [
            { $match: { status: { $in: RESOLVED_STATUSES }, updatedAt: { $gte: from } } },
            {
              $group: {
                _id: null,
                count: { $sum: 1 },
                avgMs: { $avg: { $subtract: ["$updatedAt", "$createdAt"] } },
              },
            },
          ],
          openBacklog: [{ $match: { status: { $in: OPEN_STATUSES } } }, { $count: "n" }],
          unassignedOpen: [
            { $match: { status: { $in: OPEN_STATUSES }, assignedTo: null } },
            { $count: "n" },
          ],
          workload: [
            { $match: { assignedTo: { $ne: null } } },
            {
              $group: {
                _id: "$assignedTo",
                open: { $sum: { $cond: [{ $in: ["$status", OPEN_STATUSES] }, 1, 0] } },
                resolved: { $sum: { $cond: [{ $in: ["$status", RESOLVED_STATUSES] }, 1, 0] } },
              },
            },
            { $sort: { open: -1, resolved: -1 } },
          ],
        },
      },
    ]),
  ]);

  const workloadRows = ticketAgg.workload || [];
  const users = await User.find({ _id: { $in: workloadRows.map((w) => w._id) } }).select(
    "name role"
  );
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const toMap = (rows, keys) => {
    const out = Object.fromEntries(keys.map((k) => [k, 0]));
    rows.forEach((r) => {
      if (r._id in out) out[r._id] = r.count;
    });
    return out;
  };

  const resolvedInfo = ticketAgg.resolved?.[0];

  return {
        period: { days, from, to: new Date(), generatedAt: new Date() },
        alerts: {
          total: countOf(alertAgg.total),
          bySeverity: severityFromBuckets(alertAgg.severity),
          topRules: alertAgg.topRules.map((r) => ({
            ruleId: r._id,
            description: r.description,
            count: r.count,
            maxLevel: r.maxLevel,
          })),
          topAgents: alertAgg.topAgents.map((r) => ({
            name: r._id,
            count: r.count,
            maxLevel: r.maxLevel,
          })),
        },
        tickets: {
          created: countOf(ticketAgg.created),
          resolved: resolvedInfo?.count || 0,
          avgResolutionHours: resolvedInfo?.avgMs
            ? Math.round((resolvedInfo.avgMs / 3600000) * 10) / 10
            : null,
          openBacklog: countOf(ticketAgg.openBacklog),
          unassignedOpen: countOf(ticketAgg.unassignedOpen),
          bySeverity: toMap(ticketAgg.bySeverity, ["Low", "Medium", "High", "Critical"]),
          byStatus: toMap(ticketAgg.byStatus, ["Open", "In Progress", "Resolved", "Closed"]),
        },
        workload: workloadRows.map((w) => {
          const u = userMap.get(String(w._id));
          return {
            userId: w._id,
            name: u?.name || "Unknown user",
            role: u?.role || "",
            open: w.open,
            resolved: w.resolved,
          };
        }),
  };
}

// GET /api/stats/report?days=7 (SOC roles)
export const getReportSummary = asyncHandler(async (req, res) => {
  const report = await computeReportSummary(parseDays(req.query.days));
  return res.status(200).json(new apiResponse(200, report, "Report summary fetched successfully"));
});

// GET /api/stats/report/export?days=7&format=csv|pdf|docx (SOC roles): SIRA letterhead report
export const exportReportSummary = asyncHandler(async (req, res) => {
  const format = exportFormatOf(req.query);
  if (!format) throw new apiError(400, `format must be one of: ${EXPORT_FORMATS.join(", ")}`);
  const days = parseDays(req.query.days);
  const report = await computeReportSummary(days);

  await logAudit(req, {
    action: AUDIT_ACTIONS.REPORT_EXPORTED,
    target: { type: "report", label: `SOC report (${days} days) ${format.toUpperCase()}` },
    details: { days, format },
  });

  const { doc, csv } = summaryExport({ report, user: req.user, tz: req.query.tz });
  return sendExport(res, { format, baseName: `sira-soc-report-${days}d`, doc, csv });
});

const countMap = (rows, keys) => {
  const out = Object.fromEntries(keys.map((k) => [k, 0]));
  rows.forEach((r) => {
    if (r._id in out) out[r._id] = r.count;
  });
  return out;
};

// GET /api/stats/overview (SOC roles)
// Dashboard cards/charts ke liye POORE data ke asli totals (sirf "recent batch" nahi)
export const getOverviewStats = asyncHandler(async (req, res) => {
  const since24h = daysAgo(1);

  const [alertsTotal, alerts24h, highRisk24h, [ticketAgg]] = await Promise.all([
    Alert.countDocuments({}),
    Alert.countDocuments({ timestamp: { $gte: since24h } }),
    Alert.countDocuments({ timestamp: { $gte: since24h }, ruleLevel: { $gte: 9 } }),
    Ticket.aggregate([
      {
        $facet: {
          total: [{ $count: "n" }],
          byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
          bySeverity: [{ $group: { _id: "$severity", count: { $sum: 1 } } }],
          openBacklog: [{ $match: { status: { $in: OPEN_STATUSES } } }, { $count: "n" }],
          unassignedOpen: [
            { $match: { status: { $in: OPEN_STATUSES }, assignedTo: null } },
            { $count: "n" },
          ],
          criticalOpen: [
            { $match: { status: { $in: OPEN_STATUSES }, severity: "Critical" } },
            { $count: "n" },
          ],
        },
      },
    ]),
  ]);

  return res.status(200).json(
    new apiResponse(
      200,
      {
        autoTicketLevel: getSettings().autoTicketLevel,
        alerts: { total: alertsTotal, last24h: alerts24h, highRisk24h },
        tickets: {
          total: countOf(ticketAgg.total),
          openBacklog: countOf(ticketAgg.openBacklog),
          unassignedOpen: countOf(ticketAgg.unassignedOpen),
          criticalOpen: countOf(ticketAgg.criticalOpen),
          byStatus: countMap(ticketAgg.byStatus, ["Open", "In Progress", "Resolved", "Closed"]),
          bySeverity: countMap(ticketAgg.bySeverity, ["Low", "Medium", "High", "Critical"]),
        },
      },
      "Overview statistics fetched successfully"
    )
  );
});


// ======================================================================
// "My Dashboard" + Incident Management charts
// ======================================================================

const SEVERITY_SWITCH = {
  $switch: {
    branches: [
      { case: { $gte: ["$ruleLevel", 12] }, then: "Critical" },
      { case: { $gte: ["$ruleLevel", 9] }, then: "High" },
      { case: { $gte: ["$ruleLevel", 6] }, then: "Medium" },
    ],
    default: "Low",
  },
};
const MAX_RANGE_DAYS = 366;

const parseRange = (query) => {
  const to = query.to ? new Date(String(query.to)) : new Date();
  const from = query.from ? new Date(String(query.from)) : daysAgo(30);
  if (Number.isNaN(to.getTime()) || Number.isNaN(from.getTime())) {
    throw new apiError(400, "from / to must be valid dates (YYYY-MM-DD)");
  }
  // sirf tareekh di ho to poora din shamil
  if (query.to && /^\d{4}-\d{2}-\d{2}$/.test(String(query.to))) to.setUTCHours(23, 59, 59, 999);
  if (from > to) throw new apiError(400, "from must be before to");
  if (to - from > MAX_RANGE_DAYS * 86400e3) throw new apiError(400, `Date range can be at most ${MAX_RANGE_DAYS} days`);
  return { from, to };
};

// scope=mine -> sirf mujhe assign shuda (env SuperAdmin ka DB _id nahi, us ke liye hamesha "all")
const resolveScope = (req) => {
  const wantsMine = req.query.scope === "mine";
  const canBeMine = wantsMine && !req.user.isEnvSuperAdmin && req.user._id;
  return { scope: canBeMine ? "mine" : "all", userId: canBeMine ? req.user._id : null };
};

const bucket = () => ({ total: 0, bySeverity: emptySeverity() });

// GET /api/stats/dashboard?from=&to=&scope=mine|all
export const getDashboardStats = asyncHandler(async (req, res) => {
  const { from, to } = parseRange(req.query);
  const { scope, userId } = resolveScope(req);

  const alertPipeline = [
    { $match: { timestamp: { $gte: from, $lte: to } } },
    {
      $lookup: {
        from: Ticket.collection.name,
        localField: "ticketRef",
        foreignField: "_id",
        pipeline: [{ $project: { status: 1, assignedTo: 1 } }],
        as: "t",
      },
    },
    { $addFields: { tk: { $first: "$t" }, sev: SEVERITY_SWITCH } },
    ...(userId ? [{ $match: { "tk.assignedTo": userId } }] : []),
    {
      $facet: {
        counts: [
          {
            $group: {
              _id: { closed: { $in: [{ $ifNull: ["$tk.status", "none"] }, RESOLVED_STATUSES] }, sev: "$sev" },
              count: { $sum: 1 },
            },
          },
        ],
        breakdown: [
          { $group: { _id: "$agentName", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 6 },
        ],
      },
    },
  ];

  const ticketMatch = { createdAt: { $gte: from, $lte: to }, ...(userId ? { assignedTo: userId } : {}) };
  const ticketPipeline = [
    { $match: ticketMatch },
    {
      $addFields: {
        stageN: { $ifNull: ["$stage", "investigation"] },
        categoryN: { $ifNull: ["$category", "Other"] },
        closed: { $in: ["$status", RESOLVED_STATUSES] },
      },
    },
    {
      $facet: {
        counts: [
          { $group: { _id: { stage: "$stageN", closed: "$closed", sev: "$severity" }, count: { $sum: 1 } } },
        ],
        categories: [
          { $group: { _id: { stage: "$stageN", category: "$categoryN" }, count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ],
      },
    },
  ];

  const [[alertAgg], [ticketAgg]] = await Promise.all([
    Alert.aggregate(alertPipeline),
    Ticket.aggregate(ticketPipeline),
  ]);

  const section = () => ({ open: bucket(), closed: bucket(), breakdown: [] });
  const out = { alerts: section(), investigations: section(), incidents: section() };

  const add = (sec, closed, sev, count) => {
    const b = closed ? sec.closed : sec.open;
    b.total += count;
    if (sev in b.bySeverity) b.bySeverity[sev] += count;
  };

  (alertAgg?.counts || []).forEach((r) => add(out.alerts, r._id.closed, r._id.sev, r.count));
  out.alerts.breakdown = (alertAgg?.breakdown || []).map((r) => ({ name: r._id || "Unknown", count: r.count }));

  (ticketAgg?.counts || []).forEach((r) => {
    const sec = r._id.stage === "incident" ? out.incidents : out.investigations;
    add(sec, r._id.closed, r._id.sev, r.count);
  });
  (ticketAgg?.categories || []).forEach((r) => {
    const sec = r._id.stage === "incident" ? out.incidents : out.investigations;
    if (sec.breakdown.length < 6) sec.breakdown.push({ name: r._id.category, count: r.count });
  });

  return res.status(200).json(
    new apiResponse(200, { period: { from, to }, scope, ...out }, "Dashboard statistics fetched successfully")
  );
});

const MONTH_TYPES = ["alert", "investigation", "incident"];

// GET /api/stats/monthly?type=alert|investigation|incident&months=12&tz=Asia/Karachi
export const getMonthlyTrend = asyncHandler(async (req, res) => {
  const type = MONTH_TYPES.includes(req.query.type) ? req.query.type : "alert";
  const months = Math.min(24, Math.max(1, Number(req.query.months) || 12));
  const timezone = parseTimezone(req.query.tz);

  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
  // timezone ka farq poora karne ke liye ek din pehle se (khaali mahine baad mein filter ho jate hain)
  const since = new Date(start.getTime() - 86400e3);

  const monthKey = (field) => ({ $dateToString: { format: "%Y-%m", date: field, timezone } });
  const sevCount = (sevExpr) =>
    Object.fromEntries(
      ["Low", "Medium", "High", "Critical"].map((s) => [s.toLowerCase(), { $sum: { $cond: [{ $eq: [sevExpr, s] }, 1, 0] } }])
    );

  const rows =
    type === "alert"
      ? await Alert.aggregate([
          { $match: { timestamp: { $gte: since } } },
          { $addFields: { sev: SEVERITY_SWITCH } },
          { $group: { _id: monthKey("$timestamp"), total: { $sum: 1 }, ...sevCount("$sev") } },
        ])
      : await Ticket.aggregate([
          {
            $match: {
              createdAt: { $gte: since },
              stage: type === "incident" ? "incident" : { $ne: "incident" },
            },
          },
          { $group: { _id: monthKey("$createdAt"), total: { $sum: 1 }, ...sevCount("$severity") } },
        ]);

  const byMonth = new Map(rows.map((r) => [r._id, r]));
  const series = [];
  for (let i = 0; i < months; i += 1) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const r = byMonth.get(key);
    series.push({
      month: key,
      total: r?.total || 0,
      critical: r?.critical || 0,
      high: r?.high || 0,
      medium: r?.medium || 0,
      low: r?.low || 0,
    });
  }

  return res.status(200).json(new apiResponse(200, { type, months, timezone, series }, "Monthly trend fetched successfully"));
});
