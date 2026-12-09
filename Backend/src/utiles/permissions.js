// Feature permissions ka dil: role default + role-wise tabdeeliyan ek jagah se.
//
//   effectiveFeatures(user)  -> us user ke paas jo features hain (sorted array)
//   can(user, "cases.report")-> boolean
//   requireFeature("x")      -> express middleware (403 agar nahi)
//
// SuperAdmin (env wala) ke liye kuch bhi set nahi hota: usay hamesha sab milta hai,
// taake koi ghalti se khud ko lock-out na kar le.
import mongoose from "mongoose";
import Permission from "../models/permission.model.js";
import { ROLES } from "../models/users.model.js";
import {
  DEFAULT_FEATURES_BY_ROLE,
  EDITABLE_ROLES,
  FEATURE_KEYS,
} from "../constant/features.js";
import { apiError } from "./apiError.js";

// 30s cache: har request par DB query na ho.
const CACHE_MS = 30_000;
let cache = null; // { doc: {roleDefaults}, at }

const emptyDoc = () => ({ roleDefaults: {} });

const normalizeDoc = (doc) => {
  if (!doc) return emptyDoc();
  const roleDefaults = {};
  for (const role of EDITABLE_ROLES) {
    const raw = doc.roleDefaults?.[role];
    const out = {};
    if (raw && typeof raw === "object") {
      for (const [key, value] of Object.entries(raw)) {
        if (FEATURE_KEYS.includes(key) && typeof value === "boolean") out[key] = value;
      }
    }
    roleDefaults[role] = out;
  }
  return { roleDefaults };
};

export async function loadPermissions({ fresh = false } = {}) {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.doc;
  // DB connected na ho (startup / tests) to sirf defaults
  if (mongoose.connection.readyState !== 1) {
    const doc = cache?.doc || emptyDoc();
    if (!cache) cache = { doc, at: Date.now() };
    return doc;
  }
  try {
    const raw = await Permission.findOne({ key: "access" }).lean();
    cache = { doc: normalizeDoc(raw), at: Date.now() };
  } catch {
    if (!cache) cache = { doc: emptyDoc(), at: Date.now() };
  }
  return cache.doc;
}

export const resetPermissionsCache = () => {
  cache = null;
};

/** Ek user ke saare features (role default + role tabdeeliyan) (sorted, catalog order). */
export function featuresFor(user, doc) {
  if (!user?.role) return [];
  if (user.role === ROLES.SUPER_ADMIN) return FEATURE_KEYS.slice();

  const defaults = new Set(DEFAULT_FEATURES_BY_ROLE[user.role] || []);
  const roleOverrides = doc?.roleDefaults?.[user.role] || {};
  for (const [key, value] of Object.entries(roleOverrides)) {
    if (value) defaults.add(key);
    else defaults.delete(key);
  }

  return FEATURE_KEYS.filter((k) => defaults.has(k));
}

export const can = (user, feature, doc) => featuresFor(user, doc).includes(feature);

/** Middleware: pehle `protect` chale, phir yeh. */
export const requireFeature = (feature) => async (req, res, next) => {
  try {
    if (!req.user) throw new apiError(401, "Not authenticated");
    const doc = await loadPermissions();
    if (!can(req.user, feature, doc)) {
      throw new apiError(403, `Your account does not have access to this feature (${feature})`);
    }
    next();
  } catch (err) {
    next(err);
  }
};

/** Permission page ke liye poora matrix: har role ka effective set + jo default se hata hai. */
export async function permissionsSnapshot({ fresh = false } = {}) {
  const doc = await loadPermissions({ fresh });
  const roles = {};
  for (const role of EDITABLE_ROLES) {
    const defaults = DEFAULT_FEATURES_BY_ROLE[role] || [];
    const overrides = doc.roleDefaults[role] || {};
    const effective = FEATURE_KEYS.filter((k) => {
      if (k in overrides) return overrides[k];
      return defaults.includes(k);
    });
    roles[role] = { defaults, overrides, effective };
  }
  return { roles, doc };
}
