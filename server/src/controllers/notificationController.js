import Notification from "../models/Notification.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { notFound } from "../utils/httpError.js";
import { notificationView } from "../views/notificationView.js";

const unreadCountOf = (userId) => Notification.countDocuments({ recipient: userId, read: false });

/** GET /api/notifications — newest first, with the unread count. */
export const listNotifications = asyncHandler(async (req, res) => {
  const notices = await Notification.find({ recipient: req.user._id }).sort({ createdAt: -1, _id: -1 }).limit(200);
  res.json({ notifications: notices.map(notificationView), unreadCount: await unreadCountOf(req.user._id) });
});

/** GET /api/notifications/unread-count */
export const unreadCount = asyncHandler(async (req, res) => {
  res.json({ unreadCount: await unreadCountOf(req.user._id) });
});

/** PATCH /api/notifications/:id/read */
export const markRead = asyncHandler(async (req, res) => {
  const notice = await Notification.findOneAndUpdate({ _id: req.params.id, recipient: req.user._id }, { read: true }, { new: true });
  if (!notice) throw notFound("Notice not found.");
  res.json({ notification: notificationView(notice), unreadCount: await unreadCountOf(req.user._id) });
});

/** PATCH /api/notifications/read-all */
export const markAllRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ recipient: req.user._id, read: false }, { read: true });
  res.json({ unreadCount: 0 });
});
