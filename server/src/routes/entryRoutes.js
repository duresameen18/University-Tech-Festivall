import { Router } from "express";
import { createWorkshopEntry, myEntries, withdraw } from "../controllers/entryController.js";
import { allow, protect } from "../middleware/auth.js";
import { ROLES } from "../config/constants.js";

const router = Router();
router.use(protect);
router.get("/mine", allow(ROLES.PARTICIPANT), myEntries);
router.post("/", allow(ROLES.PARTICIPANT), createWorkshopEntry);
router.post("/:id/withdraw", allow(ROLES.PARTICIPANT, ROLES.ORGANIZER), withdraw);
export default router;
