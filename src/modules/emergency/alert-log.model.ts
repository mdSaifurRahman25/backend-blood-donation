import mongoose, {
  Schema,
  type Document,
  type Model,
  type Types,
} from "mongoose";

export type AlertChannel = "PUSH" | "TELEGRAM" | "SMS" | "WHATSAPP" | "IVR";
export type AlertStatus =
  | "SENT"
  | "ACCEPTED"
  | "DECLINED"
  | "NO_RESPONSE"
  | "CANCELLED_BY_LOCK";

export interface IAlertLog {
  requestId: Types.ObjectId;
  requestCode: string;
  donorId: Types.ObjectId;
  donorName: string;
  channel: AlertChannel;
  tier: 1 | 2 | 3;
  status: AlertStatus;
  costBdt: number;
  sentAt: Date;
  respondedAt: Date | null;
}

export interface IAlertLogDocument extends IAlertLog, Document {}

const alertLogSchema = new Schema<IAlertLogDocument>(
  {
    requestId: {
      type: Schema.Types.ObjectId,
      ref: "EmergencyRequest",
      required: true,
      index: true,
    },
    requestCode: { type: String, required: true, index: true },
    donorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    donorName: { type: String, required: true },
    channel: {
      type: String,
      enum: ["PUSH", "TELEGRAM", "SMS", "WHATSAPP", "IVR"],
      required: true,
    },
    tier: { type: Number, enum: [1, 2, 3], required: true },
    status: {
      type: String,
      enum: ["SENT", "ACCEPTED", "DECLINED", "NO_RESPONSE", "CANCELLED_BY_LOCK"],
      default: "SENT",
    },
    costBdt: { type: Number, default: 0 },
    sentAt: { type: Date, default: Date.now },
    respondedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const AlertLog: Model<IAlertLogDocument> =
  mongoose.models.AlertLog ??
  mongoose.model<IAlertLogDocument>("AlertLog", alertLogSchema);
