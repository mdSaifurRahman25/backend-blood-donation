import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT.js";
import {
  getMyProfile,
  patchMyProfile,
  searchDonors,
} from "./user.controller.js";

const router = Router();

router.get("/search", searchDonors);
router.get("/profile", verifyJWT, getMyProfile);
router.patch("/profile", verifyJWT, patchMyProfile);

export default router;
