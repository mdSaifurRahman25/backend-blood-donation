import mongoose, {
  Schema,
  type Document,
  type Model,
  type Types,
} from "mongoose";

export interface IFund {
  userId: Types.ObjectId;
  userName: string;
  userEmail: string;
  amount: number;
  currency: string;
  transactionId: string;
  paymentMethod: "sslcommerz" | "stripe";
  status: "pending" | "paid" | "failed" | "canceled";
  fundingDate: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IFundDocument extends IFund, Document {}

const fundSchema = new Schema<IFundDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    userName: {
      type: String,
      required: true,
      trim: true,
    },
    userEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [10, "Minimum funding amount is 10 BDT"],
    },
    currency: {
      type: String,
      default: "BDT",
      uppercase: true,
      trim: true,
    },
    transactionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    paymentMethod: {
      type: String,
      enum: ["sslcommerz", "stripe"],
      default: "sslcommerz",
    },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "canceled"],
      default: "pending",
      index: true,
    },
    fundingDate: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

export const Fund: Model<IFundDocument> =
  mongoose.models.Fund ?? mongoose.model<IFundDocument>("Fund", fundSchema);
