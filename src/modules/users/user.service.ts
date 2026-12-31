import { AppError } from "../../utils/AppError.js";
import { getCooldownInfo, normalizeBdPhone } from "../../utils/phone.js";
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
  phone?: string | null;
  lastDonatedAt?: string | null;
  isAvailable?: boolean;
  telegramChatId?: string | null;
}

export function serializeUser(user: IUserDocument) {
  const cooldown = getCooldownInfo(user.lastDonatedAt);
  return {
    _id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone ?? null,
    avatar: user.avatar,
    bloodGroup: user.bloodGroup,
    district: user.district,
    upazila: user.upazila,
    lastDonatedAt: user.lastDonatedAt ? user.lastDonatedAt.toISOString() : null,
    isAvailable: user.isAvailable ?? true,
    telegramChatId: user.telegramChatId ?? null,
    partnerGroupId: user.partnerGroupId ? String(user.partnerGroupId) : null,
    reliabilityScore: user.reliabilityScore ?? 100,
    cooldown,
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
  const updates: Record<string, unknown> = {};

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

  if (input.phone !== undefined) {
    if (!input.phone || !input.phone.trim()) {
      updates.phone = null;
    } else {
      const normalized = normalizeBdPhone(input.phone);
      if (!normalized) {
        throw new AppError(
          400,
          "Please enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX)"
        );
      }
      updates.phone = normalized;
    }
  }

  if (input.lastDonatedAt !== undefined) {
    if (!input.lastDonatedAt) {
      updates.lastDonatedAt = null;
    } else {
      const parsed = new Date(input.lastDonatedAt);
      if (Number.isNaN(parsed.getTime())) {
        throw new AppError(400, "Invalid last donation date");
      }
      updates.lastDonatedAt = parsed;
    }
  }

  if (typeof input.isAvailable === "boolean") {
    updates.isAvailable = input.isAvailable;
  }

  if (input.telegramChatId !== undefined) {
    updates.telegramChatId = input.telegramChatId?.trim() || null;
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
