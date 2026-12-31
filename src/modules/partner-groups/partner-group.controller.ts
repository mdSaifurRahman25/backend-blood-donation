import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../../middlewares/verifyJWT.js";
import { AppError } from "../../utils/AppError.js";
import { DONATION_COOLDOWN_DAYS, normalizeBdPhone } from "../../utils/phone.js";
import { BLOOD_GROUPS, User, type BloodGroup } from "../users/user.model.js";
import {
  ClubMembership,
  type ClubRole,
  type MembershipStatus,
} from "./club-membership.model.js";
import { PartnerGroup } from "./partner-group.model.js";

function toSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export async function listPartnerGroups(
  req: Request,
  res: Response
): Promise<void> {
  const showAll = req.query.all === "true";
  const filter = showAll ? {} : { isVerified: true };
  const groups = await PartnerGroup.find(filter)
    .sort({ isVerified: -1, createdAt: -1 })
    .limit(100);

  const enriched = await Promise.all(
    groups.map(async (g) => {
      const donorCount = await User.countDocuments({
        partnerGroupId: g._id,
        status: "active",
      });
      return {
        _id: String(g._id),
        name: g.name,
        slug: g.slug,
        logoUrl: g.logoUrl,
        description: g.description,
        district: g.district,
        upazila: g.upazila,
        isVerified: g.isVerified,
        totalMatches: g.totalMatches,
        donorCount,
        createdAt: g.createdAt,
      };
    })
  );

  res.status(200).json({ ok: true, data: enriched });
}

export async function listMyPartnerGroups(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) throw new AppError(401, "Authentication required");

  let groups;
  const roleByClubId = new Map<string, ClubRole>();

  if (req.user.role === "admin") {
    groups = await PartnerGroup.find({}).sort({ createdAt: -1 });
  } else {
    const staffMemberships = await ClubMembership.find({
      userId: req.user._id,
      status: "approved",
      clubRole: { $in: ["club_admin", "club_volunteer"] },
    });
    const clubIds = staffMemberships.map((m) => {
      roleByClubId.set(String(m.clubId), m.clubRole);
      return m.clubId;
    });

    groups = await PartnerGroup.find({
      $or: [{ adminUserId: req.user._id }, { _id: { $in: clubIds } }],
    }).sort({ createdAt: -1 });
  }

  const enriched = await Promise.all(
    groups.map(async (g) => {
      const donorCount = await User.countDocuments({
        partnerGroupId: g._id,
        status: "active",
      });
      const isOwnerOrSuperAdmin =
        req.user?.role === "admin" ||
        String(g.adminUserId) === String(req.user?._id);
      const myClubRole: ClubRole = isOwnerOrSuperAdmin
        ? "club_admin"
        : (roleByClubId.get(String(g._id)) ?? "club_volunteer");

      return {
        _id: String(g._id),
        name: g.name,
        slug: g.slug,
        logoUrl: g.logoUrl,
        description: g.description,
        district: g.district,
        upazila: g.upazila,
        adminEmail: g.adminEmail,
        adminPhone: g.adminPhone,
        isVerified: g.isVerified,
        totalMatches: g.totalMatches,
        donorCount,
        myClubRole,
        createdAt: g.createdAt,
      };
    })
  );

  res.status(200).json({ ok: true, data: enriched });
}

export async function createPartnerGroup(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) throw new AppError(401, "Authentication required");

  const body = req.body as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const rawSlug =
    typeof body.slug === "string" && body.slug.trim()
      ? toSlug(body.slug)
      : toSlug(name);
  const logoUrl = typeof body.logoUrl === "string" ? body.logoUrl.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  const district =
    typeof body.district === "string" ? body.district.trim() : "";
  const upazila = typeof body.upazila === "string" ? body.upazila.trim() : "";
  const rawPhone =
    typeof body.adminPhone === "string" ? body.adminPhone.trim() : "";

  if (!name || !rawSlug || !district || !upazila || !rawPhone) {
    throw new AppError(
      400,
      "Group name, district, upazila, and admin phone number are required"
    );
  }

  const normalizedPhone = normalizeBdPhone(rawPhone);
  if (!normalizedPhone) {
    throw new AppError(
      400,
      "Please enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX)"
    );
  }

  const existing = await PartnerGroup.findOne({ slug: rawSlug });
  if (existing) {
    throw new AppError(409, `Group slug "${rawSlug}" is already taken`);
  }

  const created = await PartnerGroup.create({
    name,
    slug: rawSlug,
    logoUrl,
    description,
    district,
    upazila,
    adminUserId: req.user._id,
    adminEmail: req.user.email,
    adminPhone: normalizedPhone,
    isVerified: req.user.role === "admin",
  });

  await ClubMembership.create({
    userId: req.user._id,
    clubId: created._id,
    clubRole: "club_admin",
    status: "approved",
  });

  res.status(201).json({
    ok: true,
    message:
      req.user.role === "admin"
        ? "Partner group created and verified!"
        : "Partner group created! Waiting for Super Admin verification.",
    data: created,
  });
}

export async function getPartnerGroupBySlug(
  req: Request,
  res: Response
): Promise<void> {
  const slug = String(req.params.slug ?? "").toLowerCase().trim();
  const group = await PartnerGroup.findOne({ slug });
  if (!group) {
    throw new AppError(404, "Partner group not found");
  }

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - DONATION_COOLDOWN_DAYS);

  const [totalDonors, eligibleDonors, bloodBreakdown] = await Promise.all([
    User.countDocuments({ partnerGroupId: group._id, status: "active" }),
    User.countDocuments({
      partnerGroupId: group._id,
      status: "active",
      isAvailable: { $ne: false },
      $or: [{ lastDonatedAt: null }, { lastDonatedAt: { $lte: cutoff } }],
    }),
    User.aggregate<{ _id: string; count: number }>([
      { $match: { partnerGroupId: group._id, status: "active" } },
      { $group: { _id: "$bloodGroup", count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
  ]);

  res.status(200).json({
    ok: true,
    data: {
      group: {
        _id: String(group._id),
        name: group.name,
        slug: group.slug,
        logoUrl: group.logoUrl,
        description: group.description,
        district: group.district,
        upazila: group.upazila,
        isVerified: group.isVerified,
        totalMatches: group.totalMatches,
        createdAt: group.createdAt,
      },
      stats: {
        totalDonors,
        eligibleDonors,
        bloodBreakdown: bloodBreakdown.map((b) => ({
          bloodGroup: b._id,
          count: b.count,
        })),
      },
    },
  });
}

export async function verifyPartnerGroupByAdmin(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const groupId = String(req.params.id ?? "");
  const body = req.body as Record<string, unknown>;
  const isVerified = Boolean(body.isVerified);

  const updated = await PartnerGroup.findByIdAndUpdate(
    groupId,
    { $set: { isVerified } },
    { new: true }
  );
  if (!updated) throw new AppError(404, "Partner group not found");

  res.status(200).json({
    ok: true,
    message: isVerified
      ? "Partner group verified successfully"
      : "Partner group verification revoked",
    data: updated,
  });
}

interface BulkDonorRow {
  name?: string;
  phone?: string;
  email?: string;
  bloodGroup?: string;
  district?: string;
  upazila?: string;
  lastDonatedAt?: string;
}

/**
 * 1-Click CSV/Bulk Donor Importer for Partner Group Admins.
 * Normalizes BD phones, detects duplicates, and assigns donors to the partner group.
 */
export async function importGroupDonors(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) throw new AppError(401, "Authentication required");

  const slug = String(req.params.slug ?? "").toLowerCase().trim();
  const group = await PartnerGroup.findOne({ slug });
  if (!group) throw new AppError(404, "Partner group not found");

  const isClubStaff =
    String(group.adminUserId) === String(req.user._id) ||
    Boolean(
      await ClubMembership.exists({
        userId: req.user._id,
        clubId: group._id,
        clubRole: { $in: ["club_admin", "club_volunteer"] },
        status: "approved",
      })
    );
  if (!isClubStaff && req.user.role !== "admin") {
    throw new AppError(
      403,
      "Only this club's admin/volunteer or a Super Admin can import donors"
    );
  }

  const body = req.body as { donors?: BulkDonorRow[] };
  const rows = Array.isArray(body.donors) ? body.donors : [];
  if (rows.length === 0) {
    throw new AppError(400, "No donor rows provided for import");
  }
  if (rows.length > 500) {
    throw new AppError(400, "Maximum 500 donor rows per import batch");
  }

  const defaultHash = await bcrypt.hash(
    crypto.randomBytes(12).toString("hex"),
    8
  );

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;

    const name = typeof row.name === "string" ? row.name.trim() : "";
    const bloodGroup =
      typeof row.bloodGroup === "string"
        ? row.bloodGroup.trim().toUpperCase()
        : "";
    const district =
      typeof row.district === "string" && row.district.trim()
        ? row.district.trim()
        : group.district;
    const upazila =
      typeof row.upazila === "string" && row.upazila.trim()
        ? row.upazila.trim()
        : group.upazila;
    const normalizedPhone =
      typeof row.phone === "string" ? normalizeBdPhone(row.phone) : null;

    if (!name || !BLOOD_GROUPS.includes(bloodGroup as BloodGroup)) {
      errors.push(`Row ${i + 1}: Invalid name or blood group`);
      continue;
    }

    const email =
      typeof row.email === "string" && row.email.includes("@")
        ? row.email.trim().toLowerCase()
        : normalizedPhone
          ? `${normalizedPhone.replace("+", "")}@${group.slug}.bloodlink.org`
          : `member-${Date.now()}-${i}@${group.slug}.bloodlink.org`;

    const duplicate = await User.findOne({
      $or: [
        { email },
        ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
      ],
    });
    if (duplicate) {
      skipped++;
      continue;
    }

    let parsedLastDonated: Date | null = null;
    if (typeof row.lastDonatedAt === "string" && row.lastDonatedAt.trim()) {
      const dt = new Date(row.lastDonatedAt.trim());
      if (!Number.isNaN(dt.getTime())) parsedLastDonated = dt;
    }

    await User.create({
      name,
      email,
      password: defaultHash,
      phone: normalizedPhone,
      avatar: "",
      bloodGroup: bloodGroup as BloodGroup,
      district,
      upazila,
      lastDonatedAt: parsedLastDonated,
      isAvailable: true,
      partnerGroupId: group._id,
      role: "donor",
      status: "active",
    });
    imported++;
  }

  res.status(200).json({
    ok: true,
    message: `Imported ${imported} donors (${skipped} duplicates skipped)`,
    data: {
      imported,
      skipped,
      failed: errors.length,
      errors: errors.slice(0, 10),
    },
  });
}

/**
 * Authenticated member requests to join a Partner Blood Club (`club_member`, status: `pending`).
 */
export async function requestJoinClub(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) throw new AppError(401, "Authentication required");

  const slug = String(req.params.slug ?? "").toLowerCase().trim();
  const group = await PartnerGroup.findOne({ slug });
  if (!group) throw new AppError(404, "Partner club not found");

  const existing = await ClubMembership.findOne({
    userId: req.user._id,
    clubId: group._id,
  });

  if (existing) {
    res.status(200).json({
      ok: true,
      message:
        existing.status === "approved"
          ? "You are already a member of this club."
          : "Your join request is already pending approval.",
      data: {
        clubRole: existing.clubRole,
        status: existing.status,
      },
    });
    return;
  }

  const membership = await ClubMembership.create({
    userId: req.user._id,
    clubId: group._id,
    clubRole: "club_member",
    status: "pending",
  });

  res.status(201).json({
    ok: true,
    message: "Join request sent! The Club Admin will review your membership.",
    data: {
      clubRole: membership.clubRole,
      status: membership.status,
    },
  });
}

/**
 * Lists all club memberships for the currently logged-in user.
 */
export async function listMyClubMemberships(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) throw new AppError(401, "Authentication required");

  const memberships = await ClubMembership.find({ userId: req.user._id })
    .populate("clubId", "name slug district upazila isVerified")
    .sort({ createdAt: -1 });

  res.status(200).json({
    ok: true,
    data: memberships.map((m) => ({
      _id: String(m._id),
      clubRole: m.clubRole,
      status: m.status,
      club: m.clubId,
      createdAt: m.createdAt,
    })),
  });
}

/**
 * Club Admin or Super Admin lists all pending & approved members of a club.
 */
export async function listClubMembers(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) throw new AppError(401, "Authentication required");

  const slug = String(req.params.slug ?? "").toLowerCase().trim();
  const group = await PartnerGroup.findOne({ slug });
  if (!group) throw new AppError(404, "Partner club not found");

  const isClubStaff =
    String(group.adminUserId) === String(req.user._id) ||
    Boolean(
      await ClubMembership.exists({
        userId: req.user._id,
        clubId: group._id,
        clubRole: { $in: ["club_admin", "club_volunteer"] },
        status: "approved",
      })
    );

  if (!isClubStaff && req.user.role !== "admin") {
    throw new AppError(
      403,
      "Only a Club Admin, Club Volunteer, or Super Admin can view this club's members"
    );
  }

  const members = await ClubMembership.find({ clubId: group._id })
    .populate("userId", "name email bloodGroup district upazila isAvailable")
    .sort({ status: 1, createdAt: -1 });

  res.status(200).json({
    ok: true,
    data: members.map((m) => ({
      _id: String(m._id),
      clubRole: m.clubRole,
      status: m.status,
      user: m.userId,
      createdAt: m.createdAt,
    })),
  });
}

/**
 * Club Admin or Super Admin approves/rejects a member or assigns `club_volunteer` / `club_admin`.
 */
export async function updateClubMember(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) throw new AppError(401, "Authentication required");

  const slug = String(req.params.slug ?? "").toLowerCase().trim();
  const membershipId = String(req.params.membershipId ?? "");
  const group = await PartnerGroup.findOne({ slug });
  if (!group) throw new AppError(404, "Partner club not found");

  const isClubAdmin =
    String(group.adminUserId) === String(req.user._id) ||
    Boolean(
      await ClubMembership.exists({
        userId: req.user._id,
        clubId: group._id,
        clubRole: "club_admin",
        status: "approved",
      })
    );

  if (!isClubAdmin && req.user.role !== "admin") {
    throw new AppError(
      403,
      "Only a Club Admin or Super Admin can update club member roles"
    );
  }

  const body = req.body as Record<string, unknown>;
  const updates: Partial<{ clubRole: ClubRole; status: MembershipStatus }> = {};

  if (
    body.clubRole === "club_admin" ||
    body.clubRole === "club_volunteer" ||
    body.clubRole === "club_member"
  ) {
    updates.clubRole = body.clubRole;
  }

  if (
    body.status === "pending" ||
    body.status === "approved" ||
    body.status === "rejected"
  ) {
    updates.status = body.status;
  }

  const updated = await ClubMembership.findOneAndUpdate(
    { _id: membershipId, clubId: group._id },
    { $set: updates },
    { new: true }
  ).populate("userId", "name email bloodGroup district upazila isAvailable");

  if (!updated) throw new AppError(404, "Club membership not found");

  if (updates.status === "approved") {
    await User.findByIdAndUpdate(updated.userId, {
      $set: { partnerGroupId: group._id },
    });
  }

  res.status(200).json({
    ok: true,
    message: "Club member updated successfully",
    data: {
      _id: String(updated._id),
      clubRole: updated.clubRole,
      status: updated.status,
      user: updated.userId,
    },
  });
}
