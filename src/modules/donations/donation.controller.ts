import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../../middlewares/verifyJWT.js";
import { AppError } from "../../utils/AppError.js";
import { BLOOD_GROUPS, type BloodGroup } from "../users/user.model.js";
import {
  DONATION_STATUSES,
  DonationRequest,
  type DonationStatus,
} from "./donation.model.js";

export async function createDonationRequest(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }

  const body = req.body as Record<string, unknown>;
  const recipientName =
    typeof body.recipientName === "string" ? body.recipientName.trim() : "";
  const recipientDistrict =
    typeof body.recipientDistrict === "string"
      ? body.recipientDistrict.trim()
      : "";
  const recipientUpazila =
    typeof body.recipientUpazila === "string"
      ? body.recipientUpazila.trim()
      : "";
  const hospitalName =
    typeof body.hospitalName === "string" ? body.hospitalName.trim() : "";
  const fullAddress =
    typeof body.fullAddress === "string" ? body.fullAddress.trim() : "";
  const bloodGroup =
    typeof body.bloodGroup === "string" ? body.bloodGroup.trim() : "";
  const donationDate =
    typeof body.donationDate === "string" ? body.donationDate.trim() : "";
  const donationTime =
    typeof body.donationTime === "string" ? body.donationTime.trim() : "";
  const requestMessage =
    typeof body.requestMessage === "string" ? body.requestMessage.trim() : "";

  if (
    !recipientName ||
    !recipientDistrict ||
    !recipientUpazila ||
    !hospitalName ||
    !fullAddress ||
    !bloodGroup ||
    !donationDate ||
    !donationTime ||
    !requestMessage
  ) {
    throw new AppError(400, "All donation request fields are required");
  }

  if (!BLOOD_GROUPS.includes(bloodGroup as BloodGroup)) {
    throw new AppError(400, "Invalid blood group selected");
  }

  const created = await DonationRequest.create({
    requesterId: req.user._id,
    requesterName: req.user.name,
    requesterEmail: req.user.email,
    recipientName,
    recipientDistrict,
    recipientUpazila,
    hospitalName,
    fullAddress,
    bloodGroup: bloodGroup as BloodGroup,
    donationDate,
    donationTime,
    requestMessage,
    donationStatus: "pending",
    donorInfo: null,
  });

  res.status(201).json({
    ok: true,
    message: "Blood donation request created successfully",
    data: created,
  });
}

export async function getRecentMyRequests(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }

  const requests = await DonationRequest.find({ requesterId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(3);

  res.status(200).json({
    ok: true,
    data: requests,
  });
}

export async function getMyDonationRequests(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }

  const rawStatus =
    typeof req.query.status === "string" ? req.query.status.trim() : "";
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = { requesterId: req.user._id };
  if (
    rawStatus &&
    rawStatus !== "all" &&
    DONATION_STATUSES.includes(rawStatus as DonationStatus)
  ) {
    filter.donationStatus = rawStatus;
  }

  const [requests, total] = await Promise.all([
    DonationRequest.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    DonationRequest.countDocuments(filter),
  ]);

  res.status(200).json({
    ok: true,
    data: requests,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function updateDonationRequest(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }

  const requestId = req.params.id;
  const existing = await DonationRequest.findById(requestId);
  if (!existing) {
    throw new AppError(404, "Donation request not found");
  }

  const isOwner = String(existing.requesterId) === String(req.user._id);
  const isAdmin = req.user.role === "admin";
  if (!isOwner && !isAdmin) {
    throw new AppError(
      403,
      "Only the requester or an admin can edit this donation request"
    );
  }

  const body = req.body as Record<string, unknown>;
  const updates: Record<string, unknown> = {};

  const stringFields = [
    "recipientName",
    "recipientDistrict",
    "recipientUpazila",
    "hospitalName",
    "fullAddress",
    "donationDate",
    "donationTime",
    "requestMessage",
  ] as const;

  for (const field of stringFields) {
    if (typeof body[field] === "string") {
      const trimmed = (body[field] as string).trim();
      if (!trimmed) {
        throw new AppError(400, `${field} cannot be empty`);
      }
      updates[field] = trimmed;
    }
  }

  if (typeof body.bloodGroup === "string") {
    const bg = body.bloodGroup.trim();
    if (!BLOOD_GROUPS.includes(bg as BloodGroup)) {
      throw new AppError(400, "Invalid blood group selected");
    }
    updates.bloodGroup = bg;
  }

  const updated = await DonationRequest.findByIdAndUpdate(
    requestId,
    { $set: updates },
    { new: true, runValidators: true }
  );

  res.status(200).json({
    ok: true,
    message: "Donation request updated successfully",
    data: updated,
  });
}

export async function deleteDonationRequest(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }

  const requestId = req.params.id;
  const existing = await DonationRequest.findById(requestId);
  if (!existing) {
    throw new AppError(404, "Donation request not found");
  }

  const isOwner = String(existing.requesterId) === String(req.user._id);
  const isAdmin = req.user.role === "admin";
  if (!isOwner && !isAdmin) {
    throw new AppError(
      403,
      "Only the requester or an admin can delete this donation request"
    );
  }

  await existing.deleteOne();

  res.status(200).json({
    ok: true,
    message: "Donation request deleted successfully",
    data: { id: String(existing._id) },
  });
}

export async function getPublicPendingRequests(
  req: Request,
  res: Response
): Promise<void> {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
  const skip = (page - 1) * limit;

  const filter = { donationStatus: "pending" as const };
  const [requests, total] = await Promise.all([
    DonationRequest.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    DonationRequest.countDocuments(filter),
  ]);

  res.status(200).json({
    ok: true,
    data: requests,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function getDonationRequestById(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const requestId = req.params.id;
  const item = await DonationRequest.findById(requestId);
  if (!item) {
    throw new AppError(404, "Donation request not found");
  }

  res.status(200).json({
    ok: true,
    data: item,
  });
}

export async function confirmDonation(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }

  const requestId = req.params.id;
  const item = await DonationRequest.findById(requestId);
  if (!item) {
    throw new AppError(404, "Donation request not found");
  }

  if (item.donationStatus !== "pending") {
    throw new AppError(
      400,
      `Cannot donate to a request that is already "${item.donationStatus}"`
    );
  }

  item.donationStatus = "inprogress";
  item.donorInfo = {
    name: req.user.name,
    email: req.user.email,
    donorId: req.user._id,
  };

  await item.save();

  res.status(200).json({
    ok: true,
    message: "Thank you! Donation confirmed and marked in progress.",
    data: item,
  });
}

export async function updateDonationStatus(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }

  const requestId = req.params.id;
  const body = req.body as Record<string, unknown>;
  const nextStatus =
    typeof body.donationStatus === "string" ? body.donationStatus.trim() : "";

  if (!DONATION_STATUSES.includes(nextStatus as DonationStatus)) {
    throw new AppError(400, "Invalid donation status");
  }

  const item = await DonationRequest.findById(requestId);
  if (!item) {
    throw new AppError(404, "Donation request not found");
  }

  const isOwner = String(item.requesterId) === String(req.user._id);
  const isStaff = req.user.role === "admin" || req.user.role === "volunteer";
  if (!isOwner && !isStaff) {
    throw new AppError(
      403,
      "You do not have permission to update this donation status"
    );
  }

  if (isOwner && !isStaff) {
    if (
      item.donationStatus !== "inprogress" ||
      (nextStatus !== "done" && nextStatus !== "canceled")
    ) {
      throw new AppError(
        400,
        "Requesters can only mark an in-progress request as done or canceled"
      );
    }
  }

  item.donationStatus = nextStatus as DonationStatus;
  if (nextStatus === "pending") {
    item.donorInfo = null;
  }

  await item.save();

  res.status(200).json({
    ok: true,
    message: `Donation status updated to ${nextStatus}`,
    data: item,
  });
}

export async function getAllDonationRequests(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const rawStatus =
    typeof req.query.status === "string" ? req.query.status.trim() : "";
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};
  if (
    rawStatus &&
    rawStatus !== "all" &&
    DONATION_STATUSES.includes(rawStatus as DonationStatus)
  ) {
    filter.donationStatus = rawStatus;
  }

  const [requests, total] = await Promise.all([
    DonationRequest.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    DonationRequest.countDocuments(filter),
  ]);

  res.status(200).json({
    ok: true,
    data: requests,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
