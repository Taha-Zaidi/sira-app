// Alert aur threat-intel tuning: sirf .env se (DB / Settings page ab nahi).
// Settings page ab har user ki apni app preferences (theme, alerts) ke liye hai.
const bool = (v, fallback) => (v === undefined || v === "" ? fallback : !["off", "false", "0", "no"].includes(String(v).toLowerCase()));
const num = (v, fallback) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : fallback);

export const getSettings = () => ({
  autoTicketLevel: num(process.env.AUTO_TICKET_LEVEL, 7),
  notifyMinLevel: num(process.env.NOTIFY_MIN_LEVEL, 9),
  alertGrouping: bool(process.env.ALERT_GROUPING, true),
  groupNotifyMinutes: num(process.env.ALERT_GROUP_NOTIFY_MINUTES, 60),
});
