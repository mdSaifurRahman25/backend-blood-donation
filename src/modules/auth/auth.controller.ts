import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { SignOptions } from "jsonwebtoken";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";
import {
  BLOOD_GROUPS,
  User,
  type BloodGroup,
  type IUserDocument,
} from "../users/user.model.js";

export interface JwtPayload {
  userId: string;
  email: string;
  role: string;
}

export function signAuthToken(user: IUserDocument): string {
  const payload: JwtPayload = {
    userId: String(user._id),
    email: user.email,
    role: user.role,
  };
  const options: SignOptions = {
    expiresIn: env.jwtExpiresIn as NonNullable<SignOptions["expiresIn"]>,
  };
  return jwt.sign(payload, env.jwtSecret, options);
}

function serializeUser(user: IUserDocument) {
  return {
    _id: String(user._id),
    name: user.name,
    email: user.email,
    avatar: user.avatar,
    bloodGroup: user.bloodGroup,
    district: user.district,
    upazila: user.upazila,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function setAuthCookie(res: Response, token: string): void {
  res.cookie("bloodlink_token", token, {
    httpOnly: true,
    secure: env.nodeEnv === "production",
    sameSite: env.nodeEnv === "production" ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

export async function registerUser(req: Request, res: Response): Promise<void> {
  const body = req.body as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const avatar = typeof body.avatar === "string" ? body.avatar.trim() : "";
  const bloodGroup =
    typeof body.bloodGroup === "string" ? body.bloodGroup.trim() : "";
  const district =
    typeof body.district === "string" ? body.district.trim() : "";
  const upazila = typeof body.upazila === "string" ? body.upazila.trim() : "";

  if (!name || !email || !password || !bloodGroup || !district || !upazila) {
    throw new AppError(
      400,
      "Name, email, password, blood group, district, and upazila are required"
    );
  }

  if (password.length < 6) {
    throw new AppError(400, "Password must be at least 6 characters");
  }

  if (!BLOOD_GROUPS.includes(bloodGroup as BloodGroup)) {
    throw new AppError(400, "Invalid blood group selected");
  }
  const validatedBloodGroup = bloodGroup as BloodGroup;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError(409, "An account with this email already exists");
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const user = await User.create({
    name,
    email,
    password: hashedPassword,
    avatar,
    bloodGroup: validatedBloodGroup,
    district,
    upazila,
    role: "donor",
    status: "active",
  });

  const token = signAuthToken(user);
  setAuthCookie(res, token);

  res.status(201).json({
    ok: true,
    message: "Registration successful",
    data: {
      user: serializeUser(user),
      token,
    },
  });
}

export async function loginUser(req: Request, res: Response): Promise<void> {
  const body = req.body as Record<string, unknown>;
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    throw new AppError(400, "Email and password are required");
  }

  const user = await User.findOne({ email }).select("+password");
  if (!user) {
    throw new AppError(401, "Invalid email or password");
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw new AppError(401, "Invalid email or password");
  }

  const token = signAuthToken(user);
  setAuthCookie(res, token);

  res.status(200).json({
    ok: true,
    message: "Login successful",
    data: {
      user: serializeUser(user),
      token,
    },
  });
}

import type { AuthenticatedRequest } from "../../middlewares/verifyJWT.js";

export function logoutUser(_req: Request, res: Response): void {
  res.clearCookie("bloodlink_token", {
    httpOnly: true,
    secure: env.nodeEnv === "production",
    sameSite: env.nodeEnv === "production" ? "none" : "lax",
    path: "/",
  });
  res.status(200).json({
    ok: true,
    message: "Logged out successfully",
    data: null,
  });
}

export function getCurrentUser(
  req: AuthenticatedRequest,
  res: Response
): void {
  if (!req.user) {
    throw new AppError(401, "Not authenticated");
  }
  res.status(200).json({
    ok: true,
    data: {
      user: serializeUser(req.user),
    },
  });
}

export function refreshJwtToken(
  req: AuthenticatedRequest,
  res: Response
): void {
  if (!req.user) {
    throw new AppError(401, "Not authenticated");
  }
  const token = signAuthToken(req.user);
  setAuthCookie(res, token);
  res.status(200).json({
    ok: true,
    data: {
      token,
      user: serializeUser(req.user),
    },
  });
}
