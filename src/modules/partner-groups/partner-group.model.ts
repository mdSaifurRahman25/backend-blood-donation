import mongoose, {
  Schema,
  type Document,
  type Model,
  type Types,
} from "mongoose";

export interface IPartnerGroup {
  name: string;
  slug: string;
  logoUrl: string;
  description: string;
  district: string;
  upazila: string;
  adminUserId: Types.ObjectId;
  adminEmail: string;
  adminPhone: string;
  isVerified: boolean;
  totalMatches: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPartnerGroupDocument extends IPartnerGroup, Document {}

const partnerGroupSchema = new Schema<IPartnerGroupDocument>(
  {
    name: {
      type: String,
      required: [true, "Group name is required"],
      trim: true,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: [true, "Slug is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and hyphens"],
    },
    logoUrl: {
      type: String,
      default: "",
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    district: {
      type: String,
      required: true,
      trim: true,
    },
    upazila: {
      type: String,
      required: true,
      trim: true,
    },
    adminUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    adminEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    adminPhone: {
      type: String,
      required: true,
      trim: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
      index: true,
    },
    totalMatches: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

export const PartnerGroup: Model<IPartnerGroupDocument> =
  mongoose.models.PartnerGroup ??
  mongoose.model<IPartnerGroupDocument>("PartnerGroup", partnerGroupSchema);
