import { type Document, type Model, type Types } from "mongoose";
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
export interface IPartnerGroupDocument extends IPartnerGroup, Document {
}
export declare const PartnerGroup: Model<IPartnerGroupDocument>;
//# sourceMappingURL=partner-group.model.d.ts.map