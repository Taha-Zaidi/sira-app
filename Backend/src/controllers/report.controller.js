import mongoose from "mongoose";
import Ticket from "../models/ticket.model.js";
import { asyncHandler } from "../utiles/asyncHandler.js";
import { apiError } from "../utiles/apiError.js";
import { apiResponse } from "../utiles/apiResponse.js";
import { AUDIT_ACTIONS, logAudit } from "../utiles/audit.js";
import { exportFormatOf, sendExport } from "../utiles/reportDocument.js";
import {
  CLASSIFICATIONS,
  CLIENT_EXPORT_FORMATS,
  MAX_REPORT_CASES,
  clientReportExport,
  reportDraft,
  validateClientReport,
} from "../utiles/clientReport.js";

const MAX_CASES = MAX_REPORT_CASES;

const ticketShape = "ticketCode title description stage category severity priority status source assignedTo alertCount sourceIps createdAt updatedAt analysisSummary remediation implementedRemediation";

// POST /api/reports/draft  { ids: [...] }  -> drawer ki shuruaati values
export const getReportDraft = asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  if (!ids.length) throw new apiError(400, "Select at least one case.");
  if (ids.length > MAX_CASES) throw new apiError(400, `A report can cover at most ${MAX_CASES} cases.`);

  const valid = ids.filter((id) => mongoose.Types.ObjectId.isValid(id)).slice(0, MAX_CASES);
  if (!valid.length) throw new apiError(400, "None of the selected cases are valid.");

  const tickets = await Ticket.find({ _id: { $in: valid } })
    .select(ticketShape)
    .populate("assignedTo", "name")
    .sort({ severity: 1, createdAt: 1 })
    .lean();

  if (!tickets.length) throw new apiError(404, "The selected cases could not be found.");

  return res.status(200).json(
    new apiResponse(
      200,
      {
        draft: reportDraft(tickets, req.user),
        classifications: CLASSIFICATIONS,
        found: tickets.length,
        missing: ids.length - tickets.length,
      },
      "Report draft ready"
    )
  );
});

// POST /api/reports/export?format=pdf|docx|csv
// Body: { report: {...}, format }
export const exportClientReport = asyncHandler(async (req, res) => {
  const format = exportFormatOf({ format: req.body?.format }, CLIENT_EXPORT_FORMATS);
  if (!format) throw new apiError(400, `format must be one of: ${CLIENT_EXPORT_FORMATS.join(", ")}`);

  const { value: report, errors } = validateClientReport(req.body);
  if (errors.length) throw new apiError(400, errors[0], errors);

  const codes = report.cases.map((c) => c.ticketCode);
  const tickets = await Ticket.find({ ticketCode: { $in: codes } })
    .select(ticketShape)
    .populate("assignedTo", "name")
    .lean();

  if (!tickets.length) throw new apiError(404, "None of the cases in the report exist any more.");

  // Report ki tarteeb barqarar rahe (analyst ne jis tarteeb se chuna)
  const order = new Map(codes.map((code, i) => [code, i]));
  tickets.sort((a, b) => (order.get(a.ticketCode) ?? 0) - (order.get(b.ticketCode) ?? 0));

  const { doc, csv } = clientReportExport({ tickets, report, user: req.user, tz: req.body?.tz });

  await logAudit(req, {
    action: AUDIT_ACTIONS.CLIENT_REPORT_EXPORTED,
    target: { type: "report", label: `${report.title} (${report.client || "no client"})` },
    details: { format, cases: tickets.map((t) => t.ticketCode), classification: report.classification },
  });

  const slug = (report.reference || report.client || "client").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "client";
  return sendExport(res, { format, baseName: `sira-${slug}-report`, doc, csv });
});

