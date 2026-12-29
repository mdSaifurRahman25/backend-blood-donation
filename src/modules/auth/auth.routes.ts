import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT.js";
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  refreshJwtToken,
  registerUser,
} from "./auth.controller.js";

const router = Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/logout", logoutUser);
router.get("/me", verifyJWT, getCurrentUser);
router.post("/jwt", verifyJWT, refreshJwtToken);

export default router;
