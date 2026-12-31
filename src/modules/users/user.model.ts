import mongoose, {
  Schema,
  type Document,
  type Model,
  type Types,
} from "mongoose";

export const BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const;

export type BloodGroup = (typeof BLOOD_GROUPS)[number];
export type UserRole = "donor" | "volunteer" | "admin";
export type UserStatus = "active" | "blocked";

export interface IUser {
  name: string;
  email: string;
  password: string;
  phone: string | null;
  avatar: string;
  bloodGroup: BloodGroup;
  district: string;
  upazila: string;
  lastDonatedAt: Date | null;
  isAvailable: boolean;
  telegramChatId: string | null;
  partnerGroupId: Types.ObjectId | null;
  reliabilityScore: number;
  role: UserRole;
  status: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserDocument extends IUser, Document {}

const userSchema = new Schema<IUserDocument>(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [100, "Name cannot exceed 100 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please provide a valid email address"],
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters"],
      select: false,
    },
    phone: {
      type: String,
      default: null,
      trim: true,
      sparse: true,
    },
    avatar: {
      type: String,
      default: "",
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
    district: {
      type: String,
      required: [true, "District is required"],
      trim: true,
    },
    upazila: {
      type: String,
      required: [true, "Upazila is required"],
      trim: true,
    },
    lastDonatedAt: {
      type: Date,
      default: null,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    telegramChatId: {
      type: String,
      default: null,
      trim: true,
    },
    partnerGroupId: {
      type: Schema.Types.ObjectId,
      ref: "PartnerGroup",
      default: null,
      index: true,
    },
    reliabilityScore: {
      type: Number,
      default: 100,
      min: 0,
      max: 100,
    },
    role: {
      type: String,
      enum: ["donor", "volunteer", "admin"],
      default: "donor",
    },
    status: {
      type: String,
      enum: ["active", "blocked"],
      default: "active",
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({
  bloodGroup: 1,
  district: 1,
  upazila: 1,
  status: 1,
  isAvailable: 1,
});

export const User: Model<IUserDocument> =
  mongoose.models.User ?? mongoose.model<IUserDocument>("User", userSchema);
