import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT.js";
import {
  getCurrentUser,
  handleGoogleCallback,
  loginUser,
  loginWithMobileOtp,
  logoutUser,
  refreshJwtToken,
  registerUser,
  startGoogleAuth,
} from "./auth.controller.js";

const router = Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/login-otp", loginWithMobileOtp);
router.post("/logout", logoutUser);
router.get("/me", verifyJWT, getCurrentUser);
router.post("/jwt", verifyJWT, refreshJwtToken);
router.get("/google", startGoogleAuth);
router.get("/google/callback", handleGoogleCallback);

export default router;
