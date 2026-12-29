import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT.js";
import { requireRole } from "../../middlewares/requireRole.js";
import { getDashboardStats } from "./stats.controller.js";

const router = Router();

router.get(
  "/dashboard",
  verifyJWT,
  requireRole("admin", "volunteer"),
  getDashboardStats
);

export default router;
