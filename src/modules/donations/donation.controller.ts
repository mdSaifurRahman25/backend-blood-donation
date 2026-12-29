import type { Response } from "express";
import type { AuthenticatedRequest } from "../../middlewares/verifyJWT.js";
import { AppError } from "../../utils/AppError.js";
import { BLOOD_GROUPS, type BloodGroup } from "../users/user.model.js";
import { DonationRequest } from "./donation.model.js";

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
