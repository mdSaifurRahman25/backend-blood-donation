import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT.js";
import { getMyProfile, patchMyProfile } from "./user.controller.js";

const router = Router();

router.get("/profile", verifyJWT, getMyProfile);
router.patch("/profile", verifyJWT, patchMyProfile);

export default router;
