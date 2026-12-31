import mongoose, {
  Schema,
  type Document,
  type Model,
  type Types,
} from "mongoose";

export type ClubRole = "club_admin" | "club_volunteer" | "club_member";
export type MembershipStatus = "pending" | "approved" | "rejected";

export interface IClubMembership {
  userId: Types.ObjectId;
  clubId: Types.ObjectId;
  clubRole: ClubRole;
  status: MembershipStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface IClubMembershipDocument extends IClubMembership, Document {}

const clubMembershipSchema = new Schema<IClubMembershipDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    clubId: {
      type: Schema.Types.ObjectId,
      ref: "PartnerGroup",
      required: true,
      index: true,
    },
    clubRole: {
      type: String,
      enum: ["club_admin", "club_volunteer", "club_member"],
      default: "club_member",
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
  },
  { timestamps: true }
);

clubMembershipSchema.index({ userId: 1, clubId: 1 }, { unique: true });

export const ClubMembership: Model<IClubMembershipDocument> =
  mongoose.models.ClubMembership ??
  mongoose.model<IClubMembershipDocument>(
    "ClubMembership",
    clubMembershipSchema
  );
