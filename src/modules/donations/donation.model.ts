import mongoose, {
  Schema,
  type Document,
  type Model,
  type Types,
} from "mongoose";
import { BLOOD_GROUPS, type BloodGroup } from "../users/user.model.js";

export const DONATION_STATUSES = [
  "pending",
  "inprogress",
  "done",
  "canceled",
] as const;

export type DonationStatus = (typeof DONATION_STATUSES)[number];

export interface IDonorInfo {
  name: string;
  email: string;
  donorId: Types.ObjectId;
}

export interface IDonationRequest {
  requesterId: Types.ObjectId;
  requesterName: string;
  requesterEmail: string;
  recipientName: string;
  recipientDistrict: string;
  recipientUpazila: string;
  hospitalName: string;
  fullAddress: string;
  bloodGroup: BloodGroup;
  donationDate: string;
  donationTime: string;
  requestMessage: string;
  donationStatus: DonationStatus;
  donorInfo: IDonorInfo | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IDonationRequestDocument extends IDonationRequest, Document {}

const donorInfoSchema = new Schema<IDonorInfo>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    donorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { _id: false }
);

const donationRequestSchema = new Schema<IDonationRequestDocument>(
  {
    requesterId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    requesterName: {
      type: String,
      required: [true, "Requester name is required"],
      trim: true,
    },
    requesterEmail: {
      type: String,
      required: [true, "Requester email is required"],
      trim: true,
      lowercase: true,
    },
    recipientName: {
      type: String,
      required: [true, "Recipient name is required"],
      trim: true,
    },
    recipientDistrict: {
      type: String,
      required: [true, "Recipient district is required"],
      trim: true,
    },
    recipientUpazila: {
      type: String,
      required: [true, "Recipient upazila is required"],
      trim: true,
    },
    hospitalName: {
      type: String,
      required: [true, "Hospital name is required"],
      trim: true,
    },
    fullAddress: {
      type: String,
      required: [true, "Full address is required"],
      trim: true,
    },
    bloodGroup: {
      type: String,
      required: [true, "Blood group is required"],
      enum: {
        values: BLOOD_GROUPS,
        message: "Invalid blood group",
      },
    },
    donationDate: {
      type: String,
      required: [true, "Donation date is required"],
      trim: true,
    },
    donationTime: {
      type: String,
      required: [true, "Donation time is required"],
      trim: true,
    },
    requestMessage: {
      type: String,
      required: [true, "Request message is required"],
      trim: true,
    },
    donationStatus: {
      type: String,
      enum: DONATION_STATUSES,
      default: "pending",
      index: true,
    },
    donorInfo: {
      type: donorInfoSchema,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

donationRequestSchema.index({ requesterId: 1, createdAt: -1 });
donationRequestSchema.index({ donationStatus: 1, createdAt: -1 });

export const DonationRequest: Model<IDonationRequestDocument> =
  mongoose.models.DonationRequest ??
  mongoose.model<IDonationRequestDocument>(
    "DonationRequest",
    donationRequestSchema
  );
