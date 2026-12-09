import { Router } from "express";
import {
  getPermissions,
  updateRolePermissions,
} from "../controllers/permission.controller.js";
import { protect } from "../middlewears/userAuth.middlewear.js";
import { requireFeature } from "../utiles/permissions.js";

const router = Router();

router.use(protect);

// Dekhna: "View roles and permissions" wale. Badalna: "Change roles and permissions" (default SuperAdmin).
router.get("/", requireFeature("permissions.view"), getPermissions);
router.put("/roles/:role", requireFeature("permissions.manage"), updateRolePermissions);

export default router;
