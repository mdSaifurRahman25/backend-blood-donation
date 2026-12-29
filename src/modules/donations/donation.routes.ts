import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT.js";
import { requireActiveUser } from "../../middlewares/requireActiveUser.js";
import {
  createDonationRequest,
  getMyDonationRequests,
  getRecentMyRequests,
} from "./donation.controller.js";

const router = Router();

router.post("/", verifyJWT, requireActiveUser, createDonationRequest);
router.get("/recent", verifyJWT, getRecentMyRequests);
router.get("/my", verifyJWT, getMyDonationRequests);

export default router;
