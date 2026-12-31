import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";
import { User, type IUserDocument } from "../modules/users/user.model.js";
import type { JwtPayload } from "../modules/auth/auth.controller.js";

export interface AuthenticatedRequest extends Request {
  user?: IUserDocument;
}

function extractTokenFromCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [rawKey, ...rawValueParts] = part.trim().split("=");
    if (rawKey === "bloodlink_token") {
      const joined = rawValueParts.join("=");
      return joined ? decodeURIComponent(joined) : null;
    }
  }
  return null;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  return extractTokenFromCookie(req.headers.cookie);
}

/**
 * Verifies the JWT from Authorization Bearer header or httpOnly cookie
 * and attaches the fresh User document to `req.user`.
 */
export async function verifyJWT(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    throw new AppError(401, "Authentication required. Please log in.");
  }

  let decoded: JwtPayload;
  try {
    decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
  } catch {
    throw new AppError(401, "Invalid or expired authentication token");
  }

  const user = await User.findById(decoded.userId);
  if (!user) {
    throw new AppError(401, "Authenticated user no longer exists");
  }

  req.user = user;
  next();
}

/**
 * Attaches `req.user` when a valid JWT is present, without blocking guests.
 */
export async function optionalJWT(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    next();
    return;
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    const user = await User.findById(decoded.userId);
    if (user) req.user = user;
  } catch {
    // Ignore invalid/expired token for optional routes
  }
  next();
}
