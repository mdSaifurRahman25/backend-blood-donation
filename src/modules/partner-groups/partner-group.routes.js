import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT.js";
import { requireRole } from "../../middlewares/requireRole.js";
import { createPartnerGroup, getPartnerGroupBySlug, importGroupDonors, listMyPartnerGroups, listPartnerGroups, verifyPartnerGroupByAdmin, } from "./partner-group.controller.js";
const router = Router();
router.get("/", listPartnerGroups);
router.get("/mine", verifyJWT, listMyPartnerGroups);
router.post("/", verifyJWT, createPartnerGroup);
router.get("/:slug", getPartnerGroupBySlug);
router.post("/:slug/import-donors", verifyJWT, importGroupDonors);
router.patch("/:id/verify", verifyJWT, requireRole("admin"), verifyPartnerGroupByAdmin);
export default router;
//# sourceMappingURL=partner-group.routes.js.map