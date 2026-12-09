import crypto from "crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { closeClientsFor } from "../utiles/sseHub.js";
import { AUDIT_ACTIONS, logAudit } from "../utiles/audit.js";
import User, { ROLES } from "../models/users.model.js";
import { asyncHandler } from "../utiles/asyncHandler.js";
import { apiError } from "../utiles/apiError.js";
import { apiResponse } from "../utiles/apiResponse.js";
import { featuresFor, loadPermissions } from "../utiles/permissions.js";

const signToken = (payload) => {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
  });
};

const safeEqual = (a = "", b = "") => {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

// Failed login ka audit (client ko wahi generic message milta hai; asal wajah sirf audit log mein)
const auditFailedLogin = (req, email, reason, knownUser = null) =>
  logAudit(req, {
    action: AUDIT_ACTIONS.LOGIN_FAILED,
    user: { name: "Unknown", email: String(email).slice(0, 200), role: "Anonymous" },
    result: "failure",
    target: knownUser ? { type: "user", id: knownUser._id, label: knownUser.email } : undefined,
    details: { reason },
  });

// POST /api/auth/login
export const loginUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new apiError(400, "Email and password are required");
  }

  const normalizedEmail = email.toLowerCase().trim();
  const envEmail = process.env.SUPER_ADMIN_EMAIL?.toLowerCase().trim();
  const envPassword = process.env.SUPER_ADMIN_PASSWORD;

  // 1) Check .env SuperAdmin first (not stored in DB)
  if (envEmail && envPassword && normalizedEmail === envEmail) {
    if (!safeEqual(password, envPassword)) {
      await auditFailedLogin(req, normalizedEmail, "wrong_password_env_admin");
      throw new apiError(401, "Invalid credentials");
    }

    const envAdmin = {
      id: "env-superadmin",
      name: process.env.SUPER_ADMIN_NAME || "SuperAdmin",
      email: envEmail,
      role: ROLES.SUPER_ADMIN,
    };

    const token = signToken({
      id: envAdmin.id,
      role: ROLES.SUPER_ADMIN,
      isEnvSuperAdmin: true,
    });

    await logAudit(req, {
      action: AUDIT_ACTIONS.LOGIN,
      user: { name: envAdmin.name, email: envAdmin.email, role: ROLES.SUPER_ADMIN, isEnvSuperAdmin: true },
      details: { method: "env_superadmin" },
    });

    const features = featuresFor({ ...envAdmin, _id: envAdmin.id }, await loadPermissions());

    return res
      .status(200)
      .json(
        new apiResponse(200, { token, user: { ...envAdmin, features } }, "Login successful")
      );
  }

  // 2) Otherwise authenticate DB user (SOCLead, SOCAnalyst, Employee)
  const user = await User.findOne({ email: normalizedEmail }).select("+password");

  if (!user || !user.isActive) {
    await auditFailedLogin(req, normalizedEmail, !user ? "unknown_user" : "inactive_account", user);
    throw new apiError(401, "Invalid credentials or inactive account");
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    await auditFailedLogin(req, normalizedEmail, "wrong_password", user);
    throw new apiError(401, "Invalid credentials");
  }

  const token = signToken({ id: user._id, role: user.role });

  await logAudit(req, { action: AUDIT_ACTIONS.LOGIN, user, details: { method: "password" } });

  return res.status(200).json(
    new apiResponse(
      200,
      {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          features: featuresFor(user, await loadPermissions()),
        },
      },
      "Login successful"
    )
  );
});

// POST /api/auth/users (SuperAdmin & SOCLead create DB users; SuperAdmin role cannot be created via API)
export const createUserByAdmin = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;

  if (!name || !email || !password) {
    throw new apiError(400, "Name, email, and password are required");
  }

  const assignedRole = role || ROLES.EMPLOYEE;

  if (assignedRole === ROLES.SUPER_ADMIN) {
    throw new apiError(403, "SuperAdmin is managed via environment configuration");
  }

  const allowedCreatableRoles = [ROLES.SOC_LEAD, ROLES.SOC_ANALYST, ROLES.EMPLOYEE];
  if (!allowedCreatableRoles.includes(assignedRole)) {
    throw new apiError(400, "Invalid role specified");
  }

  const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
  if (existingUser) {
    throw new apiError(409, "User with this email already exists");
  }

  const newUser = await User.create({
    name,
    email,
    password,
    role: assignedRole,
    createdBy: req.user.isEnvSuperAdmin ? "env-superadmin" : req.user._id,
  });

  await logAudit(req, {
    action: AUDIT_ACTIONS.USER_CREATED,
    target: { type: "user", id: newUser._id, label: newUser.email },
    details: { name: newUser.name, role: newUser.role },
  });

  return res.status(201).json(
    new apiResponse(
      201,
      {
        id: newUser._id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        isActive: newUser.isActive,
      },
      "User created successfully"
    )
  );
});

// GET /api/auth/users
export const listUsers = asyncHandler(async (req, res) => {
  const users = await User.find().select("-password").sort({ createdAt: -1 });

  return res
    .status(200)
    .json(new apiResponse(200, users, "Users fetched successfully"));
});

// GET /api/auth/me
export const getCurrentUser = asyncHandler(async (req, res) => {
  // Frontend har reload par features yahin se taaza karta hai (permission badalne par
  // dobara login karne ki zaroorat nahi).
  const features = featuresFor(req.user, await loadPermissions());
  const plain = typeof req.user.toObject === "function" ? req.user.toObject() : { ...req.user };
  return res
    .status(200)
    .json(new apiResponse(200, { ...plain, features }, "Current user fetched successfully"));
});

// PATCH /api/auth/users/:id/status (SuperAdmin & SOCLead) -> activate / deactivate user
export const updateUserStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { isActive } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new apiError(400, "Invalid user ID");
  }

  if (typeof isActive !== "boolean") {
    throw new apiError(400, "isActive must be true or false");
  }

  if (String(req.user._id) === String(id)) {
    throw new apiError(400, "You cannot change your own account status");
  }

  const user = await User.findByIdAndUpdate(
    id,
    { isActive },
    { returnDocument: "after" }
  ).select("-password");

  if (!user) {
    throw new apiError(404, "User not found");
  }

  await logAudit(req, {
    action: isActive ? AUDIT_ACTIONS.USER_ACTIVATED : AUDIT_ACTIONS.USER_DEACTIVATED,
    target: { type: "user", id: user._id, label: user.email },
    details: { name: user.name, role: user.role },
  });

  if (!isActive) {
    closeClientsFor(String(id)); // deactivated user ki live notification stream band
  }

  return res
    .status(200)
    .json(
      new apiResponse(
        200,
        user,
        `User ${isActive ? "activated" : "deactivated"} successfully`
      )
    );
});

// PATCH /api/auth/change-password (any logged-in DB user)
// NOTE: wrong current password par 400 dete hain, 401 nahi -- warna frontend session clear kar deta hai.
export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (req.user.isEnvSuperAdmin) {
    throw new apiError(400, "SuperAdmin password is managed in the server .env file");
  }

  if (!currentPassword || !newPassword) {
    throw new apiError(400, "Current password and new password are required");
  }

  if (String(newPassword).length < 8) {
    throw new apiError(400, "New password must be at least 8 characters");
  }

  if (currentPassword === newPassword) {
    throw new apiError(400, "New password must be different from the current password");
  }

  const user = await User.findById(req.user._id).select("+password");
  if (!user) {
    throw new apiError(404, "User not found");
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    await logAudit(req, {
      action: AUDIT_ACTIONS.PASSWORD_CHANGE_FAILED,
      result: "failure",
      target: { type: "user", id: user._id, label: user.email },
      details: { reason: "wrong_current_password" },
    });
    throw new apiError(400, "Current password is incorrect");
  }

  user.password = newPassword; // pre-save hook hash kar deta hai
  await user.save();

  await logAudit(req, {
    action: AUDIT_ACTIONS.PASSWORD_CHANGED,
    target: { type: "user", id: user._id, label: user.email },
  });

  return res
    .status(200)
    .json(new apiResponse(200, null, "Password changed successfully"));
});

// PATCH /api/auth/me  { name }  — profile drawer se apna naam badalna
export const updateProfile = asyncHandler(async (req, res) => {
  if (req.user.isEnvSuperAdmin) {
    throw new apiError(400, "SuperAdmin profile is managed in the server .env file");
  }

  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (name.length < 2 || name.length > 80) {
    throw new apiError(400, "Name must be between 2 and 80 characters");
  }

  const before = req.user.name;
  const user = await User.findByIdAndUpdate(req.user._id, { name }, { returnDocument: "after" }).select("-password");
  if (!user) throw new apiError(404, "User not found");

  if (before !== name) {
    await logAudit(req, {
      action: AUDIT_ACTIONS.PROFILE_UPDATED,
      target: { type: "user", id: user._id, label: user.email },
      details: { from: before, to: name },
    });
  }

  return res.status(200).json(new apiResponse(200, user, "Profile updated successfully"));
});
