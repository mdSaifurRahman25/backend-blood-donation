import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../../middlewares/verifyJWT.js";
import { AppError } from "../../utils/AppError.js";
import { BLOOD_GROUPS, User, type BloodGroup } from "./user.model.js";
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

export async function searchDonors(req: Request, res: Response): Promise<void> {
  const bloodGroup =
    typeof req.query.bloodGroup === "string" ? req.query.bloodGroup.trim() : "";
  const district =
    typeof req.query.district === "string" ? req.query.district.trim() : "";
  const upazila =
    typeof req.query.upazila === "string" ? req.query.upazila.trim() : "";

  const filter: Record<string, unknown> = {
    status: "active",
  };

  if (bloodGroup) {
    if (!BLOOD_GROUPS.includes(bloodGroup as BloodGroup)) {
      throw new AppError(400, "Invalid blood group filter");
    }
    filter.bloodGroup = bloodGroup;
  }

  if (district) {
    filter.district = new RegExp(`^${district.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
  }

  if (upazila) {
    filter.upazila = new RegExp(`^${upazila.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
  }

  const donors = await User.find(filter)
    .select("name email avatar bloodGroup district upazila role status createdAt")
    .sort({ createdAt: -1 })
    .limit(100);

  res.status(200).json({
    ok: true,
    data: donors,
  });
}
