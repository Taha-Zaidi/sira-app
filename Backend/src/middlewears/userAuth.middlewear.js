import jwt from "jsonwebtoken";
import User, { ROLES } from "../models/users.model.js";
import { asyncHandler } from "../utiles/asyncHandler.js";
import { apiError } from "../utiles/apiError.js";

const getEnvSuperAdmin = () => ({
  _id: "env-superadmin",
  id: "env-superadmin",
  name: process.env.SUPER_ADMIN_NAME || "System SuperAdmin",
  email: process.env.SUPER_ADMIN_EMAIL?.toLowerCase().trim(),
  role: ROLES.SUPER_ADMIN,
  isActive: true,
  isEnvSuperAdmin: true,
});

export const protect = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new apiError(401, "Authorization token missing");
  }

  const token = authHeader.split(" ")[1];
  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    throw new apiError(401, "Invalid or expired token");
  }

  if (decoded.isEnvSuperAdmin) {
    const envAdmin = getEnvSuperAdmin();
    if (!envAdmin.email || !process.env.SUPER_ADMIN_PASSWORD) {
      throw new apiError(500, "SuperAdmin credentials are not configured in .env");
    }
    req.user = envAdmin;
    return next();
  }

  const user = await User.findById(decoded.id).select("-password");
  if (!user || !user.isActive) {
    throw new apiError(401, "User not authorized or account inactive");
  }

  req.user = user;
  next();
});

export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      throw new apiError(401, "Not authenticated");
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new apiError(403, `Access denied for role '${req.user.role}'`);
    }

    next();
  };
};