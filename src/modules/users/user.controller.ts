import type { Response } from "express";
import type { AuthenticatedRequest } from "../../middlewares/verifyJWT.js";
import { AppError } from "../../utils/AppError.js";
import {
  serializeUser,
  updateUserProfile,
  type UpdateProfileInput,
} from "./user.service.js";

export function getMyProfile(
  req: AuthenticatedRequest,
  res: Response
): void {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }
  res.status(200).json({
    ok: true,
    data: serializeUser(req.user),
  });
}

export async function patchMyProfile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }

  const body = req.body as Record<string, unknown>;
  const input: UpdateProfileInput = {};
  if (typeof body.name === "string") input.name = body.name;
  if (typeof body.avatar === "string") input.avatar = body.avatar;
  if (typeof body.bloodGroup === "string") input.bloodGroup = body.bloodGroup;
  if (typeof body.district === "string") input.district = body.district;
  if (typeof body.upazila === "string") input.upazila = body.upazila;

  const updated = await updateUserProfile(String(req.user._id), input);

  res.status(200).json({
    ok: true,
    message: "Profile updated successfully",
    data: serializeUser(updated),
  });
}
