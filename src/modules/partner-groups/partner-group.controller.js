import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { AppError } from "../../utils/AppError.js";
import { DONATION_COOLDOWN_DAYS, normalizeBdPhone } from "../../utils/phone.js";
import { BLOOD_GROUPS, User } from "../users/user.model.js";
import { PartnerGroup } from "./partner-group.model.js";
function toSlug(raw) {
    return raw
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
}
export async function listPartnerGroups(req, res) {
    const showAll = req.query.all === "true";
    const filter = showAll ? {} : { isVerified: true };
    const groups = await PartnerGroup.find(filter)
        .sort({ isVerified: -1, createdAt: -1 })
        .limit(100);
    const enriched = await Promise.all(groups.map(async (g) => {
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
    }));
    res.status(200).json({ ok: true, data: enriched });
}
export async function listMyPartnerGroups(req, res) {
    if (!req.user)
        throw new AppError(401, "Authentication required");
    const filter = req.user.role === "admin" ? {} : { adminUserId: req.user._id };
    const groups = await PartnerGroup.find(filter).sort({ createdAt: -1 });
    const enriched = await Promise.all(groups.map(async (g) => {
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
            adminEmail: g.adminEmail,
            adminPhone: g.adminPhone,
            isVerified: g.isVerified,
            totalMatches: g.totalMatches,
            donorCount,
            createdAt: g.createdAt,
        };
    }));
    res.status(200).json({ ok: true, data: enriched });
}
export async function createPartnerGroup(req, res) {
    if (!req.user)
        throw new AppError(401, "Authentication required");
    const body = req.body;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const rawSlug = typeof body.slug === "string" && body.slug.trim()
        ? toSlug(body.slug)
        : toSlug(name);
    const logoUrl = typeof body.logoUrl === "string" ? body.logoUrl.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const district = typeof body.district === "string" ? body.district.trim() : "";
    const upazila = typeof body.upazila === "string" ? body.upazila.trim() : "";
    const rawPhone = typeof body.adminPhone === "string" ? body.adminPhone.trim() : "";
    if (!name || !rawSlug || !district || !upazila || !rawPhone) {
        throw new AppError(400, "Group name, district, upazila, and admin phone number are required");
    }
    const normalizedPhone = normalizeBdPhone(rawPhone);
    if (!normalizedPhone) {
        throw new AppError(400, "Please enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX)");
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
    res.status(201).json({
        ok: true,
        message: req.user.role === "admin"
            ? "Partner group created and verified!"
            : "Partner group created! Waiting for Super Admin verification.",
        data: created,
    });
}
export async function getPartnerGroupBySlug(req, res) {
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
        User.aggregate([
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
export async function verifyPartnerGroupByAdmin(req, res) {
    const groupId = String(req.params.id ?? "");
    const body = req.body;
    const isVerified = Boolean(body.isVerified);
    const updated = await PartnerGroup.findByIdAndUpdate(groupId, { $set: { isVerified } }, { new: true });
    if (!updated)
        throw new AppError(404, "Partner group not found");
    res.status(200).json({
        ok: true,
        message: isVerified
            ? "Partner group verified successfully"
            : "Partner group verification revoked",
        data: updated,
    });
}
/**
 * 1-Click CSV/Bulk Donor Importer for Partner Group Admins.
 * Normalizes BD phones, detects duplicates, and assigns donors to the partner group.
 */
export async function importGroupDonors(req, res) {
    if (!req.user)
        throw new AppError(401, "Authentication required");
    const slug = String(req.params.slug ?? "").toLowerCase().trim();
    const group = await PartnerGroup.findOne({ slug });
    if (!group)
        throw new AppError(404, "Partner group not found");
    const isGroupOwner = String(group.adminUserId) === String(req.user._id);
    if (!isGroupOwner && req.user.role !== "admin") {
        throw new AppError(403, "Only this partner group's admin or a Super Admin can import donors");
    }
    const body = req.body;
    const rows = Array.isArray(body.donors) ? body.donors : [];
    if (rows.length === 0) {
        throw new AppError(400, "No donor rows provided for import");
    }
    if (rows.length > 500) {
        throw new AppError(400, "Maximum 500 donor rows per import batch");
    }
    const defaultHash = await bcrypt.hash(crypto.randomBytes(12).toString("hex"), 8);
    let imported = 0;
    let skipped = 0;
    const errors = [];
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row)
            continue;
        const name = typeof row.name === "string" ? row.name.trim() : "";
        const bloodGroup = typeof row.bloodGroup === "string"
            ? row.bloodGroup.trim().toUpperCase()
            : "";
        const district = typeof row.district === "string" && row.district.trim()
            ? row.district.trim()
            : group.district;
        const upazila = typeof row.upazila === "string" && row.upazila.trim()
            ? row.upazila.trim()
            : group.upazila;
        const normalizedPhone = typeof row.phone === "string" ? normalizeBdPhone(row.phone) : null;
        if (!name || !BLOOD_GROUPS.includes(bloodGroup)) {
            errors.push(`Row ${i + 1}: Invalid name or blood group`);
            continue;
        }
        const email = typeof row.email === "string" && row.email.includes("@")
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
        let parsedLastDonated = null;
        if (typeof row.lastDonatedAt === "string" && row.lastDonatedAt.trim()) {
            const dt = new Date(row.lastDonatedAt.trim());
            if (!Number.isNaN(dt.getTime()))
                parsedLastDonated = dt;
        }
        await User.create({
            name,
            email,
            password: defaultHash,
            phone: normalizedPhone,
            avatar: "",
            bloodGroup: bloodGroup,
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
//# sourceMappingURL=partner-group.controller.js.map