import AuditLog from "../models/auditLog.model.js";

export const AUDIT_ACTIONS = Object.freeze({
  LOGIN: "auth.login",
  LOGIN_FAILED: "auth.login_failed",
  PASSWORD_CHANGED: "auth.password_changed",
  PASSWORD_CHANGE_FAILED: "auth.password_change_failed",
  USER_CREATED: "user.created",
  USER_ACTIVATED: "user.activated",
  USER_DEACTIVATED: "user.deactivated",
  TICKET_CREATED: "ticket.created",
  TICKET_AUTO_CREATED: "ticket.auto_created",
  TICKET_FROM_ALERT: "ticket.created_from_alert",
  TICKET_STATUS: "ticket.status_changed",
  TICKET_SEVERITY: "ticket.severity_changed",
  TICKET_ASSIGNED: "ticket.assigned",
  TICKET_COMMENT: "ticket.comment_added",
  TICKET_ENRICHED: "ticket.enrichment_rerun",
  TICKET_UPDATED: "ticket.updated",
  TICKET_STAGE: "ticket.stage_changed",
  TICKET_BULK_STATUS: "ticket.bulk_status_changed",
  TICKET_EXPORTED: "ticket.exported",
  PROFILE_UPDATED: "user.profile_updated",
  TI_LOOKUP: "threat_intel.lookup",
  TI_TICKET_CREATED: "threat_intel.ticket_created",
  AUDIT_EXPORTED: "audit.exported",
  ALERT_EXPORTED: "alert.exported",
  REPORT_EXPORTED: "report.exported",
  PERMISSIONS_UPDATED: "permissions.role_updated",
  CLIENT_REPORT_EXPORTED: "report.client_exported",
});

// "::ffff:1.2.3.4" (IPv4 over IPv6 socket) ko saada "1.2.3.4" bana do
const cleanIp = (ip) => (ip ? String(ip).replace(/^::ffff:/i, "") : null);

const clientInfo = (req) => ({
  ip: cleanIp(req?.ip || req?.socket?.remoteAddress),
  userAgent: String(req?.headers?.["user-agent"] || "").slice(0, 300) || null,
});

const actorFields = (user) => {
  if (!user) return { actor: null, actorName: "System", actorEmail: null, actorRole: "System" };
  return {
    actor: user.isEnvSuperAdmin ? null : user._id || user.id || null,
    actorName: user.name || "Unknown",
    actorEmail: user.email || null,
    actorRole: user.role || "Unknown",
  };
};

/**
 * Audit entry likhta hai. KABHI throw nahi karta: audit fail hone se asal kaam nahi rukna chahiye
 * (lekin error console mein zaroor aata hai).
 *
 * @param req    express request (ip / user-agent / req.user ke liye); system events ke liye null
 * @param opts   { action, user?, target?: {type,id,label}, details?, result? }
 *               user na diya jaye to req.user use hota hai (login jaise cases mein explicitly dein)
 */
export async function logAudit(req, { action, user, target, details, result = "success" }) {
  try {
    await AuditLog.create({
      ...actorFields(user !== undefined ? user : req?.user),
      action,
      result,
      targetType: target?.type ?? null,
      targetId: target?.id != null ? String(target.id) : null,
      targetLabel: target?.label ?? null,
      details: details || {},
      ...clientInfo(req),
    });
  } catch (err) {
    console.error("[audit] failed to write audit log:", err.message);
  }
}

// System (Wazuh integration etc.) ke events
export const logSystemAudit = (opts) => logAudit(null, { ...opts, user: null });
