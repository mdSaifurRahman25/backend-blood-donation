import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../../middlewares/verifyJWT.js";
export declare function listPartnerGroups(req: Request, res: Response): Promise<void>;
export declare function listMyPartnerGroups(req: AuthenticatedRequest, res: Response): Promise<void>;
export declare function createPartnerGroup(req: AuthenticatedRequest, res: Response): Promise<void>;
export declare function getPartnerGroupBySlug(req: Request, res: Response): Promise<void>;
export declare function verifyPartnerGroupByAdmin(req: AuthenticatedRequest, res: Response): Promise<void>;
/**
 * 1-Click CSV/Bulk Donor Importer for Partner Group Admins.
 * Normalizes BD phones, detects duplicates, and assigns donors to the partner group.
 */
export declare function importGroupDonors(req: AuthenticatedRequest, res: Response): Promise<void>;
//# sourceMappingURL=partner-group.controller.d.ts.map