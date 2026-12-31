import crypto from "node:crypto";
import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { SignOptions } from "jsonwebtoken";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";
import { normalizeBdPhone } from "../../utils/phone.js";
import {
  BLOOD_GROUPS,
  User,
  type BloodGroup,
  type IUserDocument,
} from "../users/user.model.js";
import { serializeUser } from "../users/user.service.js";
import { OtpRecord } from "../emergency/otp.model.js";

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

export function setAuthCookie(res: Response, token: string): void {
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
  const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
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

  let normalizedPhone: string | null = null;
  if (rawPhone) {
    normalizedPhone = normalizeBdPhone(rawPhone);
    if (!normalizedPhone) {
      throw new AppError(
        400,
        "Please enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX)"
      );
    }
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
    phone: normalizedPhone,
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

/**
 * Finds an existing user by normalized BD phone or auto-creates a member account.
 * Emergency requesters default to `isAvailable: false`; donors accepting a slot default to `true`.
 */
export async function findOrCreatePhoneUser(
  phone: string,
  options: { preferredName?: string; isAvailable?: boolean } = {}
): Promise<{ user: IUserDocument; isNewAccount: boolean }> {
  const { preferredName, isAvailable = false } = options;
  const existing = await User.findOne({ phone });
  if (existing) {
    return { user: existing, isNewAccount: false };
  }

  const hashedPassword = await bcrypt.hash(
    crypto.randomBytes(16).toString("hex"),
    10
  );
  const cleanDigits = phone.replace(/\D/g, "");
  const fallbackEmail = `${cleanDigits}@phone.bloodlink.org`;

  const byEmail = await User.findOne({ email: fallbackEmail });
  if (byEmail) {
    byEmail.phone = phone;
    await byEmail.save();
    return { user: byEmail, isNewAccount: false };
  }

  const created = await User.create({
    name: preferredName?.trim() || `Member ${cleanDigits.slice(-4)}`,
    email: fallbackEmail,
    password: hashedPassword,
    phone,
    avatar: "",
    bloodGroup: "O+",
    district: "Dhaka",
    upazila: "Dhanmondi",
    isAvailable,
    role: "donor",
    status: "active",
  });

  return { user: created, isNewAccount: true };
}

/**
 * Mobile OTP Login: verifies 6-digit OTP and logs in (auto-creating account if first time).
 */
export async function loginWithMobileOtp(
  req: Request,
  res: Response
): Promise<void> {
  const body = req.body as Record<string, unknown>;
  const phone = normalizeBdPhone(
    typeof body.phone === "string" ? body.phone : ""
  );
  const code = typeof body.code === "string" ? body.code.trim() : "";

  if (!phone || !code) {
    throw new AppError(400, "Valid mobile number and 6-digit OTP are required");
  }

  const record = await OtpRecord.findOne({
    phone,
    code,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (!record) {
    throw new AppError(400, "Invalid or expired OTP code");
  }

  record.verified = true;
  await record.save();

  const { user, isNewAccount } = await findOrCreatePhoneUser(phone);
  const token = signAuthToken(user);
  setAuthCookie(res, token);

  res.status(200).json({
    ok: true,
    message: isNewAccount
      ? "Mobile verified & your BloodLink account has been created!"
      : "Logged in with mobile OTP successfully",
    data: {
      user: serializeUser(user),
      token,
      isNewAccount,
    },
  });
}

/**
 * Starts Google OAuth 2.0 flow by redirecting to Google's consent screen.
 */
export function startGoogleAuth(req: Request, res: Response): void {
  if (!env.googleClientId || !env.googleClientSecret) {
    res.redirect(
      `${env.primaryClientUrl}/login?error=${encodeURIComponent(
        "Google Login is not configured yet. Please add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend environment variables."
      )}`
    );
    return;
  }

  const nextPath =
    typeof req.query.next === "string" && req.query.next.startsWith("/")
      ? req.query.next
      : "/dashboard";

  const redirectUri = `${env.serverUrl}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "offline",
    prompt: "select_account",
    state: nextPath,
  });

  res.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
}

/**
 * Handles Google OAuth 2.0 callback, creates or finds user, issues JWT, and redirects to frontend.
 */
export async function handleGoogleCallback(
  req: Request,
  res: Response
): Promise<void> {
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state =
    typeof req.query.state === "string" && req.query.state.startsWith("/")
      ? req.query.state
      : "/dashboard";

  if (!code || !env.googleClientId || !env.googleClientSecret) {
    res.redirect(
      `${env.primaryClientUrl}/login?error=${encodeURIComponent("Google authentication was canceled or misconfigured.")}`
    );
    return;
  }

  try {
    const redirectUri = `${env.serverUrl}/api/auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }).toString(),
    });

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error("Failed to exchange Google OAuth code");
    }

    const profileRes = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      }
    );
    const profile = (await profileRes.json()) as {
      email?: string;
      name?: string;
      picture?: string;
    };

    const email = profile.email?.trim().toLowerCase();
    if (!email) {
      throw new Error("Google account did not return an email address");
    }

    let user = await User.findOne({ email });
    let isNewAccount = false;

    if (!user) {
      const hashedPassword = await bcrypt.hash(
        crypto.randomBytes(16).toString("hex"),
        10
      );
      user = await User.create({
        name: profile.name?.trim() || email.split("@")[0] || "BloodLink Donor",
        email,
        password: hashedPassword,
        avatar: profile.picture || "",
        bloodGroup: "O+",
        district: "Dhaka",
        upazila: "Dhanmondi",
        role: "donor",
        status: "active",
      });
      isNewAccount = true;
    } else if (!user.avatar && profile.picture) {
      user.avatar = profile.picture;
      await user.save();
    }

    const jwtToken = signAuthToken(user);
    setAuthCookie(res, jwtToken);

    const callbackParams = new URLSearchParams({
      token: jwtToken,
      next: isNewAccount ? "/dashboard/profile?welcome=google" : state,
    });
    res.redirect(
      `${env.primaryClientUrl}/auth/callback?${callbackParams.toString()}`
    );
  } catch (err) {
    console.error("Google OAuth callback failed:", err);
    res.redirect(
      `${env.primaryClientUrl}/login?error=${encodeURIComponent("Google sign-in failed. Please try again.")}`
    );
  }
}
