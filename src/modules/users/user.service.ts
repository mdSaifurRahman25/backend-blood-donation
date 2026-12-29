import { AppError } from "../../utils/AppError.js";
import {
  BLOOD_GROUPS,
  User,
  type BloodGroup,
  type IUserDocument,
} from "./user.model.js";

export interface UpdateProfileInput {
  name?: string;
  avatar?: string;
  bloodGroup?: string;
  district?: string;
  upazila?: string;
}

export function serializeUser(user: IUserDocument) {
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

/**
 * Updates only whitelisted profile fields; email, role, and status are locked.
 */
export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<IUserDocument> {
  const updates: Partial<{
    name: string;
    avatar: string;
    bloodGroup: BloodGroup;
    district: string;
    upazila: string;
  }> = {};

  if (typeof input.name === "string") {
    const trimmed = input.name.trim();
    if (trimmed.length < 2) {
      throw new AppError(400, "Name must be at least 2 characters");
    }
    updates.name = trimmed;
  }

  if (typeof input.avatar === "string") {
    updates.avatar = input.avatar.trim();
  }

  if (typeof input.bloodGroup === "string") {
    const bg = input.bloodGroup.trim();
    if (!BLOOD_GROUPS.includes(bg as BloodGroup)) {
      throw new AppError(400, "Invalid blood group");
    }
    updates.bloodGroup = bg as BloodGroup;
  }

  if (typeof input.district === "string") {
    const dist = input.district.trim();
    if (!dist) throw new AppError(400, "District cannot be empty");
    updates.district = dist;
  }

  if (typeof input.upazila === "string") {
    const upa = input.upazila.trim();
    if (!upa) throw new AppError(400, "Upazila cannot be empty");
    updates.upazila = upa;
  }

  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!updated) {
    throw new AppError(404, "User not found");
  }

  return updated;
}
