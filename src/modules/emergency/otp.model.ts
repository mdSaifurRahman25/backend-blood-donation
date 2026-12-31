import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IOtpRecord {
  phone: string;
  code: string;
  verified: boolean;
  otpToken: string | null;
  expiresAt: Date;
  createdAt: Date;
}

export interface IOtpRecordDocument extends IOtpRecord, Document {}

const otpSchema = new Schema<IOtpRecordDocument>(
  {
    phone: { type: String, required: true, index: true },
    code: { type: String, required: true },
    verified: { type: Boolean, default: false },
    otpToken: { type: String, default: null, index: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);

export const OtpRecord: Model<IOtpRecordDocument> =
  mongoose.models.OtpRecord ??
  mongoose.model<IOtpRecordDocument>("OtpRecord", otpSchema);
