import { Router } from "express";
import { createEvent, getEvent, listEvents, monitorEvent, setPublished, updateEvent } from "../controllers/eventController.js";
import { allow, optionalAuth, protect } from "../middleware/auth.js";
import { ROLES } from "../config/constants.js";

const router = Router();
const managers = allow(ROLES.ORGANIZER, ROLES.ADMIN);

router.get("/", optionalAuth, listEvents);
router.get("/:code", optionalAuth, getEvent);
router.get("/:code/monitor", protect, managers, monitorEvent);
router.post("/", protect, allow(ROLES.ORGANIZER), createEvent);
router.put("/:code", protect, managers, updateEvent);
router.patch("/:code/publish", protect, managers, setPublished);
export default router;
