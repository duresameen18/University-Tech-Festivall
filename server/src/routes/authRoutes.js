import { Router } from "express";
import { demoLogin, listDemoAccounts, login, me, register } from "../controllers/authController.js";
import { protect } from "../middleware/auth.js";

const router = Router();
router.post("/register", register);
router.post("/login", login);
router.get("/me", protect, me);
router.get("/demo", listDemoAccounts);
router.post("/demo", demoLogin);
export default router;
