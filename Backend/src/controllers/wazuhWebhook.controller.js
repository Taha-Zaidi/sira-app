import Alert from "../models/Alert.model.js";
import Ticket from "../models/ticket.model.js";
import { notifySocStaff } from "../utiles/notifier.js";
import { routeAlertToTicket, mapSeverity } from "../utiles/alertGrouping.js";
import { extractSourceIp } from "../utiles/enrichment/ip.js";
import { classifyAlert } from "../utiles/alertClassifier.js";
import { queueTicketEnrichment, maxIpsPerTicket } from "../utiles/enrichment/service.js";
import { AUDIT_ACTIONS, logSystemAudit } from "../utiles/audit.js";
import { asyncHandler } from "../utiles/asyncHandler.js";
import { apiError } from "../utiles/apiError.js";
import { apiResponse } from "../utiles/apiResponse.js";
import { getSettings } from "../utiles/settings.js";

export const handleWazuhWebhook = asyncHandler(async (req, res) => {
  const secret = req.headers["x-wazuh-secret"];
  if (!secret || secret !== process.env.WAZUH_WEBHOOK_SECRET) {
    throw new apiError(401, "Unauthorized webhook request");
  }

  const payload = req.body || {};
  const alertObj = payload.alert || payload;

  const wazuhAlertId = alertObj.id ? String(alertObj.id) : null;
  const agentId = alertObj.agent?.id ? String(alertObj.agent.id) : "unknown";
  const agentName = alertObj.agent?.name ? String(alertObj.agent.name) : "unknown-agent";
  const ruleId = String(alertObj.rule?.id || "0");
  const ruleLevel = Number(alertObj.rule?.level ?? 0);
  const ruleDescription = alertObj.rule?.description || "Wazuh security alert";
  const eventTime = alertObj.timestamp ? new Date(alertObj.timestamp) : new Date();
  const srcIp = extractSourceIp(alertObj);
  const { source, provider } = classifyAlert(alertObj);

  if (Number.isNaN(ruleLevel)) {
    throw new apiError(400, "Invalid alert rule level");
  }

  const duplicateResponse = (existing) =>
    res.status(200).json(
      new apiResponse(200, { alertId: existing._id, ticketCreated: false }, "Duplicate alert ignored")
    );

  if (wazuhAlertId) {
    const existingAlert = await Alert.findOne({ wazuhAlertId });
    if (existingAlert) return duplicateResponse(existingAlert);
  }

  let savedAlert;
  try {
    savedAlert = await Alert.create({
      wazuhAlertId,
      agentId,
      agentName,
      ruleId,
      ruleLevel,
      ruleDescription,
      timestamp: eventTime,
      rawAlert: alertObj,
      source,
      intelProvider: provider,
    });
  } catch (err) {
    // Wazuh ek hi alert do baar bhej de aur dono ek sath aayen to unique index yahan pakadta hai
    if (err?.code === 11000 && wazuhAlertId) {
      const existing = await Alert.findOne({ wazuhAlertId });
      if (existing) return duplicateResponse(existing);
    }
    throw err;
  }

  const settings = getSettings();
  const ticketThreshold = settings.autoTicketLevel;
  let routed = null;

  if (ruleLevel >= ticketThreshold) {
    routed = await routeAlertToTicket(
      { Ticket, Alert },
      {
        savedAlert, ruleId, ruleLevel, ruleDescription, agentId, agentName,
        eventTime, srcIp, ticketThreshold, groupingEnabled: settings.alertGrouping, source, provider,
      }
    );
  }

  const ticket = routed?.ticket || null;
  const created = routed?.outcome === "created";
  const joined = routed?.outcome === "joined";

  if (created) {
    await logSystemAudit({
      action: AUDIT_ACTIONS.TICKET_AUTO_CREATED,
      target: { type: "ticket", id: ticket._id, label: ticket.ticketCode },
      details: { ruleId, agentName, ruleLevel, source, alertId: String(savedAlert._id) },
    });
  }

  // Source IP ki reputation background mein (naya IP + ticket par 5 IPs se kam)
  if (ticket && srcIp && routed.newIp && (ticket.sourceIps?.length || 0) < maxIpsPerTicket()) {
    queueTicketEnrichment(ticket._id, [srcIp]);
  }

  // ---- Live notifications: shor se bachne ke liye grouping ke andar khamoshi ----
  const notifyMinLevel = settings.notifyMinLevel;
  const severity = mapSeverity(ruleLevel);
  const tag = source === "threat_intel" ? `[TI${provider ? `:${provider}` : ""}] ` : "";
  const renotifyMinutes = settings.groupNotifyMinutes;

  if (ruleLevel >= notifyMinLevel) {
    if (!ticket) {
      // threshold se neeche, lekin notify level se upar: sirf alert notification
      await notifySocStaff({
        type: "alert",
        title: `${tag}${severity} alert: ${ruleDescription}`,
        message: `${agentName} · rule ${ruleId} · level ${ruleLevel}`,
        severity,
        link: source === "threat_intel" ? "/dashboard/threat-intel" : "/dashboard/incidents",
      });
    } else if (created) {
      await notifySocStaff({
        type: "ticket_created",
        title: `${tag}${severity} alert: ${ruleDescription}`,
        message: `${agentName} · rule ${ruleId} · level ${ruleLevel} · ${ticket.ticketCode}`,
        severity,
        link: `/dashboard/cases/${ticket._id}`,
      });
    } else if (joined) {
      const gapMinutes = routed.previousLastAlertAt
        ? (eventTime.getTime() - new Date(routed.previousLastAlertAt).getTime()) / 60000
        : 0;

      if (routed.escalated) {
        await notifySocStaff({
          type: "ticket_updated",
          title: `Escalated to ${routed.severity}: ${ticket.ticketCode}`,
          message: `${ruleDescription} (${agentName}) — now ${routed.alertCount} alerts, latest level ${ruleLevel}`,
          severity: routed.severity,
          link: `/dashboard/cases/${ticket._id}`,
        });
      } else if (gapMinutes >= renotifyMinutes) {
        await notifySocStaff({
          type: "ticket_updated",
          title: `Activity resumed on ${ticket.ticketCode}`,
          message: `${ruleDescription} (${agentName}) — ${routed.alertCount} alerts total`,
          severity: routed.severity,
          link: `/dashboard/cases/${ticket._id}`,
        });
      }
      // warna: ticket mein sirf counter badhta hai, koi notification nahi
    }
  }

  return res.status(201).json(
    new apiResponse(
      201,
      {
        alertId: savedAlert._id,
        ticketCreated: created,
        grouped: joined,
        source,
        ticketId: ticket ? ticket._id : null,
        ticketCode: ticket ? ticket.ticketCode : null,
        alertCount: routed ? routed.alertCount : null,
      },
      joined ? "Alert ingested and grouped into existing ticket" : "Alert ingested successfully"
    )
  );
});
