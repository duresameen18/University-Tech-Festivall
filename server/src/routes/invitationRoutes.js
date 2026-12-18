import { Router } from "express";
import { acceptInvitation, declineInvitation, myInvitations, revokeInvitation } from "../controllers/invitationController.js";
import { allow, protect } from "../middleware/auth.js";
import { ROLES } from "../config/constants.js";

const router = Router();
router.use(protect, allow(ROLES.PARTICIPANT));
router.get("/mine", myInvitations);
router.post("/:id/accept", acceptInvitation);
router.post("/:id/decline", declineInvitation);
router.post("/:id/revoke", revokeInvitation);
export default router;
