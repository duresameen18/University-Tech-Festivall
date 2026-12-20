import { Router } from "express";
import authRoutes from "./authRoutes.js";
import entryRoutes from "./entryRoutes.js";
import eventRoutes from "./eventRoutes.js";
import festivalRoutes from "./festivalRoutes.js";
import invitationRoutes from "./invitationRoutes.js";
import notificationRoutes from "./notificationRoutes.js";
import teamRoutes from "./teamRoutes.js";
import userRoutes from "./userRoutes.js";
import advancedRoutes from "./advancedRoutes.js";

/** Mounts every resource router under /api. */
const router = Router();
router.get("/health", (_req, res) => res.json({ ok: true, message: "Festival API is running" }));
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/festival", festivalRoutes);
router.use("/events", eventRoutes);
router.use("/entries", entryRoutes);
router.use("/teams", teamRoutes);
router.use("/invitations", invitationRoutes);
router.use("/notifications", notificationRoutes);
router.use("/", advancedRoutes);
export default router;
