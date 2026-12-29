import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IContactMessage {
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IContactMessageDocument extends IContactMessage, Document {}

const contactSchema = new Schema<IContactMessageDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true },
    subject: { type: String, default: "General Inquiry", trim: true, maxlength: 150 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: true }
);

export const ContactMessage: Model<IContactMessageDocument> =
  mongoose.models.ContactMessage ??
  mongoose.model<IContactMessageDocument>("ContactMessage", contactSchema);
