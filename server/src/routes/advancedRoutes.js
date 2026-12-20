import { Router } from "express";
import { protect, allow } from "../middleware/auth.js";
import { ROLES } from "../config/constants.js";
import {
  listVenues, upsertVenue, allocateEvent, assignJudges,
  submitPayment, reviewPayment, settleRefund, cancelEvent,
  openAttendance, setAttendance, finalizeAttendance,
  saveEvaluation, publishRanking, fileAppeal, ruleAppeal,
  getRanking, judgeAssignments, entryHistory, financialReport, auditTrace,
} from "../controllers/advancedController.js";

const router = Router();

router.get("/venues", protect, allow(ROLES.ADMIN, ROLES.ORGANIZER), listVenues);
router.post("/venues", protect, allow(ROLES.ADMIN), upsertVenue);
router.put("/venues/:code", protect, allow(ROLES.ADMIN), upsertVenue);

router.patch("/events/:code/allocate", protect, allow(ROLES.ADMIN, ROLES.ORGANIZER), allocateEvent);
router.post("/events/:code/cancel", protect, allow(ROLES.ADMIN), cancelEvent);
router.patch("/events/:code/judges", protect, allow(ROLES.ADMIN, ROLES.ORGANIZER), assignJudges);
router.post("/events/:code/attendance/open", protect, allow(ROLES.ADMIN, ROLES.ORGANIZER), openAttendance);
router.post("/events/:code/attendance/member", protect, allow(ROLES.ADMIN, ROLES.ORGANIZER), setAttendance);
router.post("/events/:code/attendance/finalize", protect, allow(ROLES.ADMIN, ROLES.ORGANIZER), finalizeAttendance);
router.get("/events/:code/ranking", getRanking);
router.post("/events/:code/publish-ranking", protect, allow(ROLES.ADMIN, ROLES.ORGANIZER), publishRanking);
router.post("/events/:code/entries/:entryId/evaluations", protect, allow(ROLES.JUDGE), saveEvaluation);
router.patch("/events/:code/entries/:entryId/evaluations", protect, allow(ROLES.JUDGE), saveEvaluation);
router.post("/events/:code/entries/:entryId/appeals", protect, allow(ROLES.PARTICIPANT), fileAppeal);

router.post("/entries/:id/payments", protect, allow(ROLES.PARTICIPANT), submitPayment);
router.patch("/payments/:id/review", protect, allow(ROLES.ADMIN), reviewPayment);
router.post("/entries/:id/refunds", protect, allow(ROLES.ADMIN), settleRefund);
router.get("/entries/:entryId/history", protect, allow(ROLES.ADMIN), entryHistory);
router.get("/payments/:reference/history", protect, allow(ROLES.ADMIN), entryHistory);

router.get("/judges/assignments", protect, allow(ROLES.JUDGE), judgeAssignments);
router.get("/reports/financial", protect, allow(ROLES.ADMIN), financialReport);
router.get("/audit/:code?", protect, allow(ROLES.ADMIN), auditTrace);

router.patch("/appeals/:id/rule", protect, allow(ROLES.ADMIN), ruleAppeal);

export default router;
