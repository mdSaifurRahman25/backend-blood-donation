import mongoose, {
  Schema,
  type Document,
  type Model,
  type Types,
} from "mongoose";
import { BLOOD_GROUPS, type BloodGroup } from "../users/user.model.js";

export type VerificationStatus =
  | "PENDING_REVIEW"
  | "AUTO_VERIFIED"
  | "REJECTED";

export type EmergencyStatus =
  | "OPEN"
  | "PARTIAL"
  | "FULFILLED"
  | "EXPIRED"
  | "CANCELLED";

export interface IAcceptedSlot {
  donorId: Types.ObjectId | null;
  donorName: string;
  donorPhone: string;
  acceptedAt: Date;
  completedAt: Date | null;
  status: "ACCEPTED" | "COMPLETED" | "NO_SHOW" | "CANCELLED";
}

export interface IEmergencyRequest {
  requestCode: string;
  requesterPhone: string;
  patientName: string;
  bloodGroup: BloodGroup;
  bagsNeeded: number;
  bagsFilled: number;
  hospitalName: string;
  district: string;
  upazila: string;
  mapsUrl: string;
  requiredTime: string;
  slipImageUrl: string;
  slipExpiresAt: Date | null;
  aiVerification: {
    isValidSlip: boolean;
    detectedBloodGroup: string;
    confidence: number;
    note: string;
  } | null;
  verificationStatus: VerificationStatus;
  status: EmergencyStatus;
  partnerGroupId: Types.ObjectId | null;
  acceptedSlots: IAcceptedSlot[];
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IEmergencyRequestDocument extends IEmergencyRequest, Document {}

const acceptedSlotSchema = new Schema<IAcceptedSlot>(
  {
    donorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    donorName: { type: String, required: true, trim: true },
    donorPhone: { type: String, required: true, trim: true },
    acceptedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ["ACCEPTED", "COMPLETED", "NO_SHOW", "CANCELLED"],
      default: "ACCEPTED",
    },
  },
  { _id: false }
);

const emergencyRequestSchema = new Schema<IEmergencyRequestDocument>(
  {
    requestCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    requesterPhone: { type: String, required: true, trim: true },
    patientName: { type: String, default: "Emergency Patient", trim: true },
    bloodGroup: {
      type: String,
      required: true,
      enum: BLOOD_GROUPS,
    },
    bagsNeeded: { type: Number, required: true, min: 1, max: 10 },
    bagsFilled: { type: Number, default: 0, min: 0 },
    hospitalName: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true },
    upazila: { type: String, required: true, trim: true },
    mapsUrl: { type: String, default: "", trim: true },
    requiredTime: { type: String, required: true, trim: true },
    slipImageUrl: { type: String, default: "", trim: true },
    slipExpiresAt: { type: Date, default: null },
    aiVerification: {
      type: new Schema(
        {
          isValidSlip: Boolean,
          detectedBloodGroup: String,
          confidence: Number,
          note: String,
        },
        { _id: false }
      ),
      default: null,
    },
    verificationStatus: {
      type: String,
      enum: ["PENDING_REVIEW", "AUTO_VERIFIED", "REJECTED"],
      default: "PENDING_REVIEW",
      index: true,
    },
    status: {
      type: String,
      enum: ["OPEN", "PARTIAL", "FULFILLED", "EXPIRED", "CANCELLED"],
      default: "OPEN",
      index: true,
    },
    partnerGroupId: {
      type: Schema.Types.ObjectId,
      ref: "PartnerGroup",
      default: null,
      index: true,
    },
    acceptedSlots: {
      type: [acceptedSlotSchema],
      default: [],
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

export const EmergencyRequest: Model<IEmergencyRequestDocument> =
  mongoose.models.EmergencyRequest ??
  mongoose.model<IEmergencyRequestDocument>(
    "EmergencyRequest",
    emergencyRequestSchema
  );
