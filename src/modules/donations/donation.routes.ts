import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT.js";
import { requireActiveUser } from "../../middlewares/requireActiveUser.js";
import { createDonationRequest } from "./donation.controller.js";

const router = Router();

router.post("/", verifyJWT, requireActiveUser, createDonationRequest);

export default router;
