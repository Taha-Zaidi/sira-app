import { Router } from "express";
import {
  loginUser,
  createUserByAdmin,
  listUsers,
  getCurrentUser,
  updateUserStatus,
  changePassword,
  updateProfile,
} from "../controllers/userAuth.controller.js";
import { protect } from "../middlewears/userAuth.middlewear.js";
import { requireFeature } from "../utiles/permissions.js";

const router = Router();

router.post("/login", loginUser);
router.get("/me", protect, getCurrentUser);
router.patch("/me", protect, updateProfile);
router.patch("/change-password", protect, changePassword);

// Users page: Roles and permissions > Manage users
router.post("/users", protect, requireFeature("users.manage"), createUserByAdmin);
router.get("/users", protect, requireFeature("users.manage"), listUsers);
router.patch("/users/:id/status", protect, requireFeature("users.manage"), updateUserStatus);

export default router;
