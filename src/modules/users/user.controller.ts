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

export async function listAllUsers(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const status =
    typeof req.query.status === "string" ? req.query.status.trim() : "";
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};
  if (status === "active" || status === "blocked") {
    filter.status = status;
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  res.status(200).json({
    ok: true,
    data: users.map(serializeUser),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function updateUserStatusByAdmin(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) throw new AppError(401, "Authentication required");

  const targetId = req.params.id;
  const body = req.body as Record<string, unknown>;
  const status = typeof body.status === "string" ? body.status.trim() : "";

  if (status !== "active" && status !== "blocked") {
    throw new AppError(400, "Status must be either 'active' or 'blocked'");
  }

  if (String(req.user._id) === targetId && status === "blocked") {
    throw new AppError(400, "You cannot block your own admin account");
  }

  const updated = await User.findByIdAndUpdate(
    targetId,
    { $set: { status } },
    { new: true }
  );
  if (!updated) throw new AppError(404, "User not found");

  res.status(200).json({
    ok: true,
    message: `User status updated to ${status}`,
    data: serializeUser(updated),
  });
}

export async function updateUserRoleByAdmin(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) throw new AppError(401, "Authentication required");

  const targetId = req.params.id;
  const body = req.body as Record<string, unknown>;
  const role = typeof body.role === "string" ? body.role.trim() : "";

  if (role !== "donor" && role !== "volunteer" && role !== "admin") {
    throw new AppError(400, "Role must be 'donor', 'volunteer', or 'admin'");
  }

  if (String(req.user._id) === targetId && role !== "admin") {
    throw new AppError(400, "You cannot demote your own admin account");
  }

  const updated = await User.findByIdAndUpdate(
    targetId,
    { $set: { role } },
    { new: true }
  );
  if (!updated) throw new AppError(404, "User not found");

  res.status(200).json({
    ok: true,
    message: `User role updated to ${role}`,
    data: serializeUser(updated),
  });
}
