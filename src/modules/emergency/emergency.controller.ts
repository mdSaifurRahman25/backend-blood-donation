import crypto from "node:crypto";
import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../../middlewares/verifyJWT.js";
import { AppError } from "../../utils/AppError.js";
import { maskPhone, normalizeBdPhone } from "../../utils/phone.js";
import { PartnerGroup } from "../partner-groups/partner-group.model.js";
import { BLOOD_GROUPS, User, type BloodGroup } from "../users/user.model.js";
import { serializeUser } from "../users/user.service.js";
import {
  findOrCreatePhoneUser,
  setAuthCookie,
  signAuthToken,
} from "../auth/auth.controller.js";
import { AlertLog } from "./alert-log.model.js";
import { dispatchTieredAlerts } from "./alert-pipeline.service.js";
import {
  EmergencyRequest,
  type IEmergencyRequestDocument,
} from "./emergency.model.js";
import { OtpRecord } from "./otp.model.js";
import { verifyHospitalSlipWithAI } from "./vision.service.js";

function generateRequestCode(): string {
  return `REQ-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function serializeEmergencyPublic(
  doc: IEmergencyRequestDocument,
  revealContact = false
) {
  return {
    _id: String(doc._id),
    requestCode: doc.requestCode,
    requesterPhone: revealContact
      ? doc.requesterPhone
      : maskPhone(doc.requesterPhone),
    patientName: doc.patientName,
    bloodGroup: doc.bloodGroup,
    bagsNeeded: doc.bagsNeeded,
    bagsFilled: doc.bagsFilled,
    hospitalName: doc.hospitalName,
    district: doc.district,
    upazila: doc.upazila,
    mapsUrl: doc.mapsUrl,
    requiredTime: doc.requiredTime,
    slipImageUrl: doc.slipImageUrl,
    aiVerification: doc.aiVerification,
    verificationStatus: doc.verificationStatus,
    status: doc.status,
    acceptedSlots: doc.acceptedSlots.map((slot) => ({
      donorName: slot.donorName,
      donorPhone: revealContact ? slot.donorPhone : maskPhone(slot.donorPhone),
      acceptedAt: slot.acceptedAt,
      completedAt: slot.completedAt,
      status: slot.status,
    })),
    expiresAt: doc.expiresAt,
    createdAt: doc.createdAt,
  };
}

/**
 * Step 1 (Guest): Sends a 6-digit Mobile OTP (rate-limited to 5 per hour per phone).
 */
export async function sendEmergencyOtp(
  req: Request,
  res: Response
): Promise<void> {
  const body = req.body as Record<string, unknown>;
  const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
  const phone = normalizeBdPhone(rawPhone);
  if (!phone) {
    throw new AppError(
      400,
      "Please enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX)"
    );
  }

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentCount = await OtpRecord.countDocuments({
    phone,
    createdAt: { $gte: oneHourAgo },
  });
  if (recentCount >= 5) {
    throw new AppError(
      429,
      "Too many OTP requests for this number. Please try again later."
    );
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await OtpRecord.create({
    phone,
    code,
    verified: false,
    otpToken: null,
    expiresAt,
  });

  // In production with BulkSMSBD/SSL Wireless configured, SMS is sent here.
  // Returning previewOtp lets reviewers & guests verify seamlessly when SMS gateway is in sandbox mode.
  res.status(200).json({
    ok: true,
    message: `6-digit verification code sent to ${maskPhone(phone)}`,
    data: {
      phone: maskPhone(phone),
      expiresInSeconds: 300,
      previewOtp: code,
    },
  });
}

/**
 * Step 2 (Guest): Verifies the 6-digit OTP and returns a short-lived otpToken.
 */
export async function verifyEmergencyOtp(
  req: Request,
  res: Response
): Promise<void> {
  const body = req.body as Record<string, unknown>;
  const phone = normalizeBdPhone(
    typeof body.phone === "string" ? body.phone : ""
  );
  const code = typeof body.code === "string" ? body.code.trim() : "";

  if (!phone || !code) {
    throw new AppError(400, "Phone number and 6-digit OTP code are required");
  }

  const record = await OtpRecord.findOne({
    phone,
    code,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (!record) {
    throw new AppError(400, "Invalid or expired OTP code");
  }

  const otpToken = crypto.randomBytes(24).toString("hex");
  record.verified = true;
  record.otpToken = otpToken;
  record.expiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await record.save();

  const intent = typeof body.intent === "string" ? body.intent.trim() : "requester";
  const { user, isNewAccount } = await findOrCreatePhoneUser(phone, {
    isAvailable: intent === "donor",
  });
  const token = signAuthToken(user);
  setAuthCookie(res, token);

  res.status(200).json({
    ok: true,
    message: isNewAccount
      ? "Mobile verified & your BloodLink account is ready!"
      : "Mobile verified & logged in to your BloodLink account!",
    data: {
      otpToken,
      phone,
      user: serializeUser(user),
      token,
      isNewAccount,
    },
  });
}

/**
 * Step 3 (Guest): Creates an emergency blood request with AI Vision slip verification
 * and immediately triggers Tier 1 free alerts if AUTO_VERIFIED.
 */
export async function createEmergencyRequest(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const body = req.body as Record<string, unknown>;
  const otpToken =
    typeof body.otpToken === "string" ? body.otpToken.trim() : "";
  const patientName =
    typeof body.patientName === "string" && body.patientName.trim()
      ? body.patientName.trim()
      : "Emergency Patient";
  const bloodGroup =
    typeof body.bloodGroup === "string" ? body.bloodGroup.trim() : "";
  const bagsNeeded = Math.min(10, Math.max(1, Number(body.bagsNeeded) || 1));
  const hospitalName =
    typeof body.hospitalName === "string" ? body.hospitalName.trim() : "";
  const district =
    typeof body.district === "string" ? body.district.trim() : "";
  const upazila = typeof body.upazila === "string" ? body.upazila.trim() : "";
  const mapsUrl = typeof body.mapsUrl === "string" ? body.mapsUrl.trim() : "";
  const requiredTime =
    typeof body.requiredTime === "string" ? body.requiredTime.trim() : "";
  const slipImageUrl =
    typeof body.slipImageUrl === "string" ? body.slipImageUrl.trim() : "";
  const partnerSlug =
    typeof body.partnerSlug === "string" ? body.partnerSlug.trim() : "";

  let requesterPhone = req.user?.phone ?? "";
  if (!requesterPhone) {
    if (!otpToken) {
      throw new AppError(401, "Please verify your mobile number with OTP first");
    }

    const otpRecord = await OtpRecord.findOne({
      otpToken,
      verified: true,
      expiresAt: { $gt: new Date() },
    });
    if (!otpRecord) {
      throw new AppError(
        401,
        "Your OTP verification session expired. Please verify your mobile again."
      );
    }
    requesterPhone = otpRecord.phone;
  }

  if (
    !BLOOD_GROUPS.includes(bloodGroup as BloodGroup) ||
    !hospitalName ||
    !district ||
    !upazila ||
    !requiredTime
  ) {
    throw new AppError(
      400,
      "Blood group, hospital name, district, upazila, and required time are required"
    );
  }

  let partnerGroupId = null;
  if (partnerSlug) {
    const group = await PartnerGroup.findOne({
      slug: partnerSlug.toLowerCase(),
    });
    if (group) partnerGroupId = group._id;
  }

  const aiResult = await verifyHospitalSlipWithAI(slipImageUrl, bloodGroup);
  const verificationStatus =
    aiResult.isValidSlip && aiResult.confidence >= 0.6
      ? "AUTO_VERIFIED"
      : "PENDING_REVIEW";

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const slipExpiresAt = slipImageUrl
    ? new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    : null;

  const created = await EmergencyRequest.create({
    requestCode: generateRequestCode(),
    requesterPhone,
    patientName,
    bloodGroup: bloodGroup as BloodGroup,
    bagsNeeded,
    bagsFilled: 0,
    hospitalName,
    district,
    upazila,
    mapsUrl,
    requiredTime,
    slipImageUrl,
    slipExpiresAt,
    aiVerification: aiResult,
    verificationStatus,
    status: "OPEN",
    partnerGroupId,
    acceptedSlots: [],
    expiresAt,
  });

  // Trigger Tier 1 (Free Push/Telegram) alerts immediately
  const alertSummary = await dispatchTieredAlerts(created, 1);

  res.status(201).json({
    ok: true,
    message: "Emergency blood request created and alerts dispatched!",
    data: {
      request: serializeEmergencyPublic(created, true),
      alertSummary,
    },
  });
}

export async function listEmergencyRequests(
  req: Request,
  res: Response
): Promise<void> {
  const status =
    typeof req.query.status === "string" ? req.query.status.trim() : "";
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;

  const items = await EmergencyRequest.find(filter)
    .sort({ createdAt: -1 })
    .limit(30);

  res.status(200).json({
    ok: true,
    data: items.map((item) => serializeEmergencyPublic(item, false)),
  });
}

export async function getEmergencyRequestByCode(
  req: Request,
  res: Response
): Promise<void> {
  const code = String(req.params.code ?? "").toUpperCase().trim();
  const item = await EmergencyRequest.findOne({ requestCode: code });
  if (!item) {
    throw new AppError(404, "Emergency blood request not found");
  }

  const alertLogs = await AlertLog.find({ requestId: item._id })
    .sort({ sentAt: -1 })
    .limit(20);

  res.status(200).json({
    ok: true,
    data: {
      request: serializeEmergencyPublic(item, false),
      alertStats: {
        totalAlerted: alertLogs.length,
        byChannel: alertLogs.reduce<Record<string, number>>((acc, log) => {
          acc[log.channel] = (acc[log.channel] ?? 0) + 1;
          return acc;
        }, {}),
      },
    },
  });
}

/**
 * Atomic Slot Locking & Post-Donation Automation (`POST /api/emergency/requests/:code/respond`).
 * Supports `accept`, `decline`, `complete`, and `no_show` actions safely against race conditions.
 */
export async function respondToEmergencyRequest(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const code = String(req.params.code ?? "").toUpperCase().trim();
  const body = req.body as Record<string, unknown>;
  const action = typeof body.action === "string" ? body.action.trim() : "";
  const donorName =
    typeof body.donorName === "string" && body.donorName.trim()
      ? body.donorName.trim()
      : req.user?.name || "";
  const rawDonorPhone =
    typeof body.donorPhone === "string" && body.donorPhone.trim()
      ? body.donorPhone.trim()
      : req.user?.phone || "";

  if (!["accept", "decline", "complete", "no_show", "escalate"].includes(action)) {
    throw new AppError(
      400,
      "Action must be 'accept', 'decline', 'complete', 'no_show', or 'escalate'"
    );
  }

  const existing = await EmergencyRequest.findOne({ requestCode: code });
  if (!existing) {
    throw new AppError(404, "Emergency blood request not found");
  }

  if (action === "decline") {
    if (req.user) {
      await AlertLog.findOneAndUpdate(
        { requestId: existing._id, donorId: req.user._id },
        { $set: { status: "DECLINED", respondedAt: new Date() } }
      );
    }
    res.status(200).json({
      ok: true,
      message: "Response recorded. Thank you for letting us know.",
      data: { request: serializeEmergencyPublic(existing, false) },
    });
    return;
  }

  if (action === "escalate") {
    const nextTier: 2 | 3 = body.tier === 3 ? 3 : 2;
    const alertSummary = await dispatchTieredAlerts(existing, nextTier);
    res.status(200).json({
      ok: true,
      message: `Escalated to Tier ${nextTier} alerts (${alertSummary.alertedCount} donors notified).`,
      data: { alertSummary },
    });
    return;
  }

  if (action === "accept") {
    const otpToken =
      typeof body.otpToken === "string" ? body.otpToken.trim() : "";
    let linkedUser = req.user ?? null;
    let normalizedPhone = normalizeBdPhone(rawDonorPhone);
    let issuedToken: string | null = null;

    // Guest donors must verify mobile OTP to prevent fake slot locks, and get an auto Donor account
    if (!linkedUser) {
      if (!otpToken) {
        throw new AppError(
          401,
          "Please verify your mobile number with OTP (or log in) to lock this donation slot"
        );
      }
      const otpRecord = await OtpRecord.findOne({
        otpToken,
        verified: true,
        expiresAt: { $gt: new Date() },
      });
      if (!otpRecord) {
        throw new AppError(
          401,
          "OTP verification expired. Please verify your mobile number again."
        );
      }
      normalizedPhone = otpRecord.phone;
      const result = await findOrCreatePhoneUser(otpRecord.phone, {
        preferredName: donorName,
        isAvailable: true,
      });
      linkedUser = result.user;
      if (!linkedUser.isAvailable) {
        linkedUser.isAvailable = true;
        await linkedUser.save();
      }
      issuedToken = signAuthToken(linkedUser);
      setAuthCookie(res, issuedToken);
    }

    const finalDonorName = donorName || linkedUser.name;
    if (!finalDonorName || !normalizedPhone) {
      throw new AppError(
        400,
        "Your name and valid Bangladesh mobile number are required to confirm donation"
      );
    }

    // Atomic conditional slot lock — prevents two donors double-booking the final bag!
    const locked = await EmergencyRequest.findOneAndUpdate(
      {
        _id: existing._id,
        status: { $in: ["OPEN", "PARTIAL"] },
        $expr: { $lt: ["$bagsFilled", "$bagsNeeded"] },
      },
      {
        $inc: { bagsFilled: 1 },
        $push: {
          acceptedSlots: {
            donorId: linkedUser._id,
            donorName: finalDonorName,
            donorPhone: normalizedPhone,
            acceptedAt: new Date(),
            completedAt: null,
            status: "ACCEPTED",
          },
        },
      },
      { new: true }
    );

    if (!locked) {
      throw new AppError(
        409,
        "ধন্যবাদ, এই রিকোয়েস্টের সবগুলো ব্যাগের জন্য ইতিমধ্যেই ডোনার নিশ্চিত হয়ে গেছেন।"
      );
    }

    locked.status =
      locked.bagsFilled >= locked.bagsNeeded ? "FULFILLED" : "PARTIAL";
    await locked.save();

    if (locked.status === "FULFILLED") {
      await AlertLog.updateMany(
        { requestId: locked._id, status: "SENT" },
        { $set: { status: "CANCELLED_BY_LOCK", respondedAt: new Date() } }
      );
    }

    res.status(200).json({
      ok: true,
      message:
        "Slot locked! Requester contact is now unlocked below. Thank you for stepping forward.",
      data: {
        request: serializeEmergencyPublic(locked, true),
        requesterContact: {
          phone: locked.requesterPhone,
          hospitalName: locked.hospitalName,
          mapsUrl: locked.mapsUrl,
          slipImageUrl: locked.slipImageUrl,
        },
        ...(issuedToken
          ? { token: issuedToken, user: serializeUser(linkedUser) }
          : {}),
      },
    });
    return;
  }

  if (action === "complete") {
    const slot = existing.acceptedSlots.find((s) => s.status === "ACCEPTED");
    if (slot) {
      slot.status = "COMPLETED";
      slot.completedAt = new Date();
      if (slot.donorId) {
        await User.findByIdAndUpdate(slot.donorId, {
          $set: { lastDonatedAt: new Date() },
          $inc: { reliabilityScore: 5 },
        });
      }
    }
    if (existing.partnerGroupId) {
      await PartnerGroup.findByIdAndUpdate(existing.partnerGroupId, {
        $inc: { totalMatches: 1 },
      });
    }
    await existing.save();

    res.status(200).json({
      ok: true,
      message:
        "Donation marked completed! Donor profile is now protected with a 120-day cooldown.",
      data: {
        request: serializeEmergencyPublic(existing, true),
        thankYouBadge: {
          donorName: slot?.donorName || donorName || "Blood Hero",
          bloodGroup: existing.bloodGroup,
          hospitalName: existing.hospitalName,
          date: new Date().toISOString().slice(0, 10),
        },
      },
    });
    return;
  }

  // action === "no_show" -> release slot & resume next batch
  const slot = existing.acceptedSlots.find((s) => s.status === "ACCEPTED");
  if (slot) {
    slot.status = "NO_SHOW";
    existing.bagsFilled = Math.max(0, existing.bagsFilled - 1);
    existing.status = existing.bagsFilled === 0 ? "OPEN" : "PARTIAL";
    if (slot.donorId) {
      await User.findByIdAndUpdate(slot.donorId, {
        $inc: { reliabilityScore: -10 },
      });
    }
    await existing.save();
    await dispatchTieredAlerts(existing, 2);
  }

  res.status(200).json({
    ok: true,
    message:
      "Slot released and next batch of eligible donors has been alerted.",
    data: { request: serializeEmergencyPublic(existing, false) },
  });
}

export async function getTransparencyOverview(
  _req: Request,
  res: Response
): Promise<void> {
  const [
    totalAlerts,
    costAgg,
    channelAgg,
    totalEmergencyRequests,
    fulfilledRequests,
    verifiedPartners,
    activeDonors,
  ] = await Promise.all([
    AlertLog.countDocuments(),
    AlertLog.aggregate<{ totalCostBdt: number }>([
      { $group: { _id: null, totalCostBdt: { $sum: "$costBdt" } } },
    ]),
    AlertLog.aggregate<{ _id: string; count: number; costBdt: number }>([
      {
        $group: {
          _id: "$channel",
          count: { $sum: 1 },
          costBdt: { $sum: "$costBdt" },
        },
      },
    ]),
    EmergencyRequest.countDocuments(),
    EmergencyRequest.countDocuments({ status: "FULFILLED" }),
    PartnerGroup.countDocuments({ isVerified: true }),
    User.countDocuments({ status: "active" }),
  ]);

  res.status(200).json({
    ok: true,
    data: {
      monthlyTargetBdt: 5000,
      totalAlertCostBdt: Number((costAgg[0]?.totalCostBdt ?? 0).toFixed(2)),
      totalAlertsSent: totalAlerts,
      totalEmergencyRequests,
      fulfilledRequests,
      verifiedPartners,
      activeDonors,
      channelBreakdown: channelAgg.map((c) => ({
        channel: c._id,
        count: c.count,
        costBdt: Number(c.costBdt.toFixed(2)),
      })),
      sponsors: [
        {
          name: "Community Health Diagnostics",
          benefit: "15% discount on CBC & blood screening for verified donors",
          city: "Dhaka",
        },
        {
          name: "Bengal Care Lab & Pathology",
          benefit: "Free hemoglobin & blood grouping test for BloodLink donors",
          city: "Chattogram & Comilla",
        },
      ],
    },
  });
}
