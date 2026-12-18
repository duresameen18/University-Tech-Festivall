import { Router } from "express";
import { protect, allow } from "../middleware/auth.js";
import { getFestival,configureFestival,advanceClock } from "../controllers/festivalController.js";
const router=Router();
router.get("/",getFestival);
router.put("/",protect,allow("Admin"),configureFestival);
router.patch("/clock",protect,allow("Admin"),advanceClock);
export default router;
