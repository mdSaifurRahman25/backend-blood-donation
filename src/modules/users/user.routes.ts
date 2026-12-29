import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT.js";
import { requireRole } from "../../middlewares/requireRole.js";
import {
  getMyProfile,
  listAllUsers,
  patchMyProfile,
  searchDonors,
  updateUserRoleByAdmin,
  updateUserStatusByAdmin,
} from "./user.controller.js";

const router = Router();

router.get("/search", searchDonors);
router.get("/profile", verifyJWT, getMyProfile);
router.patch("/profile", verifyJWT, patchMyProfile);

// Admin user management endpoints
router.get("/", verifyJWT, requireRole("admin"), listAllUsers);
router.patch(
  "/:id/status",
  verifyJWT,
  requireRole("admin"),
  updateUserStatusByAdmin
);
router.patch(
  "/:id/role",
  verifyJWT,
  requireRole("admin"),
  updateUserRoleByAdmin
);

export default router;
