import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT.js";
import { requireActiveUser } from "../../middlewares/requireActiveUser.js";
import {
  confirmDonation,
  createDonationRequest,
  deleteDonationRequest,
  getDonationRequestById,
  getMyDonationRequests,
  getPublicPendingRequests,
  getRecentMyRequests,
  updateDonationRequest,
  updateDonationStatus,
} from "./donation.controller.js";

const router = Router();

router.get("/pending", getPublicPendingRequests);
router.post("/", verifyJWT, requireActiveUser, createDonationRequest);
router.get("/recent", verifyJWT, getRecentMyRequests);
router.get("/my", verifyJWT, getMyDonationRequests);
router.get("/:id", verifyJWT, getDonationRequestById);
router.patch("/:id", verifyJWT, updateDonationRequest);
router.patch("/:id/donate", verifyJWT, confirmDonation);
router.patch("/:id/status", verifyJWT, updateDonationStatus);
router.delete("/:id", verifyJWT, deleteDonationRequest);

export default router;
