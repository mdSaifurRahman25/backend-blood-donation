import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { ContactMessage } from "./contact.model.js";

export async function submitContactMessage(
  req: Request,
  res: Response
): Promise<void> {
  const body = req.body as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const subject =
    typeof body.subject === "string" && body.subject.trim()
      ? body.subject.trim()
      : "General Inquiry";
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if (!name || !email || !message) {
    throw new AppError(400, "Name, email, and message are required");
  }

  const saved = await ContactMessage.create({
    name,
    email,
    subject,
    message,
  });

  res.status(201).json({
    ok: true,
    message: "Thank you for reaching out! We will get back to you soon.",
    data: { id: String(saved._id) },
  });
}
