import { Router } from "express";
import {
  createEmergencyRequest,
  getEmergencyRequestByCode,
  getTransparencyOverview,
  listEmergencyRequests,
  respondToEmergencyRequest,
  sendEmergencyOtp,
  verifyEmergencyOtp,
} from "./emergency.controller.js";

const router = Router();

router.post("/send-otp", sendEmergencyOtp);
router.post("/verify-otp", verifyEmergencyOtp);
router.post("/requests", createEmergencyRequest);
router.get("/requests", listEmergencyRequests);
router.get("/requests/:code", getEmergencyRequestByCode);
router.post("/requests/:code/respond", respondToEmergencyRequest);
router.get("/transparency", getTransparencyOverview);

export default router;
