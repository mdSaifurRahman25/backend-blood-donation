import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT.js";
import { requireRole } from "../../middlewares/requireRole.js";
import {
  createPartnerGroup,
  getPartnerGroupBySlug,
  importGroupDonors,
  listClubMembers,
  listMyClubMemberships,
  listMyPartnerGroups,
  listPartnerGroups,
  requestJoinClub,
  updateClubMember,
  verifyPartnerGroupByAdmin,
} from "./partner-group.controller.js";

const router = Router();

router.get("/", listPartnerGroups);
router.get("/mine", verifyJWT, listMyPartnerGroups);
router.get("/my-memberships", verifyJWT, listMyClubMemberships);
router.post("/", verifyJWT, createPartnerGroup);
router.get("/:slug", getPartnerGroupBySlug);
router.post("/:slug/join", verifyJWT, requestJoinClub);
router.get("/:slug/members", verifyJWT, listClubMembers);
router.patch("/:slug/members/:membershipId", verifyJWT, updateClubMember);
router.post("/:slug/import-donors", verifyJWT, importGroupDonors);
router.patch(
  "/:id/verify",
  verifyJWT,
  requireRole("admin"),
  verifyPartnerGroupByAdmin
);

export default router;
