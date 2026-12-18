import { Router } from "express";
import { createTeam, enterTeam, getTeam, inviteMember, leaveTeam, myTeams, transferCaptaincy } from "../controllers/teamController.js";
import { allow, protect } from "../middleware/auth.js";
import { ROLES } from "../config/constants.js";

const router = Router();
router.use(protect, allow(ROLES.PARTICIPANT));
router.get("/mine", myTeams);
router.post("/", createTeam);
router.get("/:id", getTeam);
router.post("/:id/invitations", inviteMember);
router.post("/:id/leave", leaveTeam);
router.post("/:id/transfer", transferCaptaincy);
router.post("/:id/entry", enterTeam);
export default router;
