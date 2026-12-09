import { Router } from "express";
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  streamNotifications,
} from "../controllers/notification.controller.js";
import { protect } from "../middlewears/userAuth.middlewear.js";

const router = Router();

router.use(protect);

router.get("/", getNotifications);
router.get("/stream", streamNotifications);
router.patch("/read-all", markAllNotificationsRead);
router.patch("/:id/read", markNotificationRead);

export default router;
