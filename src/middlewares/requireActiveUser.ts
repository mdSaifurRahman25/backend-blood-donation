import type { NextFunction, Response } from "express";
import type { AuthenticatedRequest } from "./verifyJWT.js";
import { AppError } from "../utils/AppError.js";

/**
 * Blocks users whose account status is `"blocked"` from creating donation requests.
 */
export function requireActiveUser(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }
  if (req.user.status !== "active") {
    throw new AppError(
      403,
      "Your account is currently blocked and cannot create donation requests."
    );
  }
  next();
}
