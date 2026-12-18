import { Router } from "express";
import { advanceClock, configureFestival, getFestival } from "../controllers/festivalController.js";
import { allow, protect } from "../middleware/auth.js";
import { ROLES } from "../config/constants.js";

const router = Router();
router.get("/", getFestival);
router.put("/", protect, allow(ROLES.ADMIN), configureFestival);
router.patch("/clock", protect, allow(ROLES.ADMIN), advanceClock);
export default router;
