import { Router } from "express";
import { createUser, listUsers, updateProfile, userCounts } from "../controllers/userController.js";
import { allow, protect } from "../middleware/auth.js";
import { ROLES } from "../config/constants.js";

const router = Router();
router.use(protect);
router.get("/", allow(ROLES.ADMIN), listUsers);
router.post("/", allow(ROLES.ADMIN), createUser);
router.get("/counts", allow(ROLES.ADMIN), userCounts);
router.put("/profile", allow(ROLES.PARTICIPANT), updateProfile);
export default router;
