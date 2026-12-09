import mongoose from "mongoose";
import Notification from "../models/notification.model.js";
import { asyncHandler } from "../utiles/asyncHandler.js";
import { apiError } from "../utiles/apiError.js";
import { apiResponse } from "../utiles/apiResponse.js";
import { addClient, removeClient } from "../utiles/sseHub.js";
import { recipientKey } from "../utiles/notifier.js";

// GET /api/notifications?limit=30 (any authenticated user)
export const getNotifications = asyncHandler(async (req, res) => {
  const key = recipientKey(req.user);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));

  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ recipient: key }).sort({ createdAt: -1 }).limit(limit),
    Notification.countDocuments({ recipient: key, read: false }),
  ]);

  return res
    .status(200)
    .json(new apiResponse(200, { notifications, unreadCount }, "Notifications fetched"));
});

// PATCH /api/notifications/:id/read
export const markNotificationRead = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new apiError(400, "Invalid notification ID");
  }

  const result = await Notification.updateOne(
    { _id: id, recipient: recipientKey(req.user) },
    { $set: { read: true } }
  );

  if (result.matchedCount === 0) {
    throw new apiError(404, "Notification not found");
  }

  return res.status(200).json(new apiResponse(200, null, "Notification marked as read"));
});

// PATCH /api/notifications/read-all
export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipient: recipientKey(req.user), read: false },
    { $set: { read: true } }
  );

  return res.status(200).json(new apiResponse(200, null, "All notifications marked as read"));
});

// GET /api/notifications/stream  (Server-Sent Events; Authorization header se authenticated)
export const streamNotifications = (req, res) => {
  const key = recipientKey(req.user);

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // nginx buffering band
  res.flushHeaders();

  res.write("retry: 5000\n\n");
  res.write("event: ready\ndata: {}\n\n");

  addClient(key, res);
  req.on("close", () => removeClient(key, res));
};
