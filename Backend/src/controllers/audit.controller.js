import AuditLog from "../models/auditLog.model.js";
import { asyncHandler } from "../utiles/asyncHandler.js";
import { apiError } from "../utiles/apiError.js";
import { apiResponse } from "../utiles/apiResponse.js";
import { AUDIT_ACTIONS, logAudit } from "../utiles/audit.js";

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseDate = (value, endOfDay = false) => {
  if (!value) return null;
  const str = String(value);
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) throw new apiError(400, `Invalid date: ${str}`);
  // sirf tareekh (YYYY-MM-DD) di ho to "to" ko din ke aakhir tak le jao
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(str)) d.setUTCHours(23, 59, 59, 999);
  return d;
};

// Query string -> mongo filter (list aur export dono isi ko use karte hain)
function buildFilter(query) {
  const { action, result, targetType, q, from, to } = query;
  const filter = {};

  if (action) {
    // "auth" = auth.* ke sab events; "auth.login" = sirf wohi
    filter.action = String(action).includes(".")
      ? String(action)
      : { $regex: `^${escapeRegex(action)}\\.` };
  }
  if (result && ["success", "failure"].includes(result)) filter.result = result;
  if (targetType) filter.targetType = String(targetType);

  const fromDate = parseDate(from);
  const toDate = parseDate(to, true);
  if (fromDate || toDate) {
    filter.createdAt = {};
    if (fromDate) filter.createdAt.$gte = fromDate;
    if (toDate) filter.createdAt.$lte = toDate;
  }

  if (q && String(q).trim()) {
    const rx = { $regex: escapeRegex(String(q).trim().slice(0, 100)), $options: "i" };
    filter.$or = [{ actorName: rx }, { actorEmail: rx }, { targetLabel: rx }, { action: rx }];
  }

  return filter;
}

// GET /api/audit-logs
export const getAuditLogs = asyncHandler(async (req, res) => {
  const filter = buildFilter(req.query);
  const pageNum = Math.max(1, Number(req.query.page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return res.status(200).json(
    new apiResponse(
      200,
      {
        logs,
        pagination: { total, page: pageNum, limit: limitNum, totalPages: Math.ceil(total / limitNum) },
      },
      "Audit logs fetched successfully"
    )
  );
});

// GET /api/audit-logs/summary  (pichhle 24 ghante)
export const getAuditSummary = asyncHandler(async (req, res) => {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [result] = await AuditLog.aggregate([
    { $match: { createdAt: { $gte: since } } },
    {
      $facet: {
        total: [{ $count: "n" }],
        failedLogins: [{ $match: { action: AUDIT_ACTIONS.LOGIN_FAILED } }, { $count: "n" }],
        logins: [{ $match: { action: AUDIT_ACTIONS.LOGIN } }, { $count: "n" }],
        userChanges: [{ $match: { action: { $regex: "^user\\." } } }, { $count: "n" }],
        ticketChanges: [{ $match: { action: { $regex: "^ticket\\." } } }, { $count: "n" }],
        topActors: [
          { $match: { actorRole: { $ne: "System" } } },
          { $group: { _id: { name: "$actorName", role: "$actorRole" }, count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 5 },
        ],
      },
    },
  ]);

  const n = (rows) => rows?.[0]?.n || 0;

  return res.status(200).json(
    new apiResponse(
      200,
      {
        windowHours: 24,
        total: n(result.total),
        failedLogins: n(result.failedLogins),
        logins: n(result.logins),
        userChanges: n(result.userChanges),
        ticketChanges: n(result.ticketChanges),
        topActors: result.topActors.map((a) => ({ name: a._id.name, role: a._id.role, count: a.count })),
      },
      "Audit summary fetched successfully"
    )
  );
});

// CSV injection se bachav: =,+,-,@ se shuru hone wale cells ko ' laga do
const csvCell = (value) => {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

const EXPORT_LIMIT = 10000;

// GET /api/audit-logs/export  (CSV, max 10,000 rows) -- export khud bhi audit hota hai
export const exportAuditLogs = asyncHandler(async (req, res) => {
  const filter = buildFilter(req.query);

  const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(EXPORT_LIMIT).lean();

  await logAudit(req, {
    action: AUDIT_ACTIONS.AUDIT_EXPORTED,
    target: { type: "audit", label: "Audit log CSV export" },
    details: { rows: logs.length, filters: req.query },
  });

  const header = [
    "Time (UTC)", "Actor", "Email", "Role", "Action", "Result",
    "Target type", "Target", "IP", "Details",
  ];
  const lines = logs.map((l) =>
    [
      new Date(l.createdAt).toISOString(), l.actorName, l.actorEmail, l.actorRole, l.action, l.result,
      l.targetType, l.targetLabel || l.targetId, l.ip, JSON.stringify(l.details || {}),
    ]
      .map(csvCell)
      .join(",")
  );

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`
  );
  return res.status(200).send([header.map(csvCell).join(","), ...lines].join("\r\n"));
});
