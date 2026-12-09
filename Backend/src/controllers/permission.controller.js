import Permission from "../models/permission.model.js";
import { asyncHandler } from "../utiles/asyncHandler.js";
import { apiError } from "../utiles/apiError.js";
import { apiResponse } from "../utiles/apiResponse.js";
import { AUDIT_ACTIONS, logAudit } from "../utiles/audit.js";
import {
  FEATURES,
  FEATURE_GROUPS,
  EDITABLE_ROLES,
  ALL_ROLES,
  DEFAULT_FEATURES_BY_ROLE,
  isFeatureKey,
} from "../constant/features.js";
import { permissionsSnapshot, resetPermissionsCache } from "../utiles/permissions.js";

// Doc se ek role ka effective set (audit ke liye chhota helper)
function effectiveForRole(role, doc) {
  const defaults = new Set(DEFAULT_FEATURES_BY_ROLE[role] || []);
  const overrides = doc?.roleDefaults?.[role] || {};
  return FEATURES.map((f) => f.key).filter((k) => (k in overrides ? overrides[k] : defaults.has(k)));
}

const catalog = () => ({
  features: FEATURES, // poora catalog (group/label ke sath)
  groups: FEATURE_GROUPS,
  roles: ALL_ROLES,
  editableRoles: EDITABLE_ROLES,
  defaults: DEFAULT_FEATURES_BY_ROLE,
});

// GET /api/permissions (SuperAdmin, SOCLead — dekhne ke liye)
export const getPermissions = asyncHandler(async (req, res) => {
  const { doc: _doc, ...snapshot } = await permissionsSnapshot({ fresh: true });
  return res.status(200).json(new apiResponse(200, { ...catalog(), ...snapshot }, "Permissions fetched successfully"));
});

// PUT /api/permissions/roles/:role  { overrides: { "cases.report": false, ... } }
// Sirf woh keys save hoti hain jo default se alag hain (null = default par wapas).
export const updateRolePermissions = asyncHandler(async (req, res) => {
  const { role } = req.params;
  if (!EDITABLE_ROLES.includes(role)) {
    throw new apiError(400, `role must be one of: ${EDITABLE_ROLES.join(", ")}`);
  }
  const incoming = req.body?.overrides;
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
    throw new apiError(400, "overrides must be an object of feature key -> true, false or null");
  }

  const defaults = new Set(DEFAULT_FEATURES_BY_ROLE[role] || []);
  const clean = {};
  for (const [key, value] of Object.entries(incoming)) {
    if (!isFeatureKey(key)) throw new apiError(400, `Unknown feature: ${key}`);
    if (value === null || value === undefined) continue; // default par wapas
    if (typeof value !== "boolean") throw new apiError(400, `${key} must be true, false or null`);
    if (value !== defaults.has(key)) clean[key] = value; // sirf asli tabdeeli rakho
  }

  const before = await permissionsSnapshot({ fresh: true });

  const doc = await Permission.findOneAndUpdate(
    { key: "access" },
    {
      $set: {
        [`roleDefaults.${role}`]: clean,
        updatedBy: { id: String(req.user._id || req.user.id || ""), name: req.user.name || "" },
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
  resetPermissionsCache();

  await logAudit(req, {
    action: AUDIT_ACTIONS.PERMISSIONS_UPDATED,
    target: { type: "permissions", label: `Role permissions: ${role}` },
    details: { role, before: before.roles[role]?.effective, after: effectiveForRole(role, doc) },
  });

  const { doc: _d1, ...snapshot } = await permissionsSnapshot({ fresh: true });
  return res.status(200).json(
    new apiResponse(200, { ...catalog(), ...snapshot }, "Role permissions saved")
  );
});

