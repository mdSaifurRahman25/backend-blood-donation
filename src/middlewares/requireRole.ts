import type { NextFunction, Response } from "express";
import type { AuthenticatedRequest } from "./verifyJWT.js";
import type { UserRole } from "../modules/users/user.model.js";
import { AppError } from "../utils/AppError.js";

/**
 * Higher-order RBAC middleware ensuring `req.user.role` is one of `allowedRoles`.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ): void => {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }
    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError(
        403,
        "You do not have permission to access this resource"
      );
    }
    next();
  };
}
