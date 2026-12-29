import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";

const MEDICAL_DISCLAIMER =
  "\n\nDisclaimer: This guidance is for general blood donation education only and is not a substitute for professional medical advice. Always consult a qualified healthcare professional or blood bank clinician before donating.";

const SYSTEM_PROMPT = `You are BloodLink Assistant, a helpful, concise AI assistant dedicated strictly to blood donation guidance (eligibility, age/weight requirements, donation interval, preparation before donating, what happens during donation, aftercare, and blood type compatibility).
- Keep responses clear, empathetic, and concise (3-6 sentences or short bullet points).
- If a user asks about unrelated topics, politely steer back to blood donation.
- Never diagnose medical conditions. Always remind users to confirm eligibility with a healthcare professional or blood bank staff.`;

function buildFallbackReply(message: string): string {
  const q = message.toLowerCase();

  if (q.includes("eligib") || q.includes("who can") || q.includes("age") || q.includes("weight")) {
    return (
      "General blood donation eligibility guidelines:\n" +
      "• Age: Typically 18–60 years old (healthy adults).\n" +
      "• Weight: At least 50 kg (110 lbs).\n" +
      "• Health: Feeling well on donation day with normal hemoglobin and blood pressure.\n" +
      "• Interval: Wait at least 3–4 months (90–120 days) between whole-blood donations." +
      MEDICAL_DISCLAIMER
    );
  }

  if (q.includes("before") || q.includes("prepar") || q.includes("eat") || q.includes("drink")) {
    return (
      "How to prepare before donating blood:\n" +
      "• Eat a healthy, iron-rich meal 2–3 hours before donating (avoid very fatty foods).\n" +
      "• Drink plenty of water (2–3 extra glasses) before your appointment.\n" +
      "• Get a good night's sleep and wear a shirt with sleeves that roll up easily." +
      MEDICAL_DISCLAIMER
    );
  }

  if (q.includes("after") || q.includes("care") || q.includes("recover") || q.includes("dizzy")) {
    return (
      "Aftercare tips following blood donation:\n" +
      "• Rest for 10–15 minutes and enjoy a light snack and fluids.\n" +
      "• Keep the bandage on for at least 4–6 hours and avoid heavy lifting for 24 hours.\n" +
      "• Stay hydrated over the next 24–48 hours; if you feel lightheaded, sit or lie down immediately." +
      MEDICAL_DISCLAIMER
    );
  }

  if (q.includes("type") || q.includes("compatib") || q.includes("o-") || q.includes("ab+")) {
    return (
      "Quick blood type compatibility overview:\n" +
      "• O- is the universal red blood cell donor (can donate red cells to almost any blood group).\n" +
      "• AB+ is the universal red blood cell recipient.\n" +
      "• Hospitals always perform cross-matching before any transfusion to ensure safety." +
      MEDICAL_DISCLAIMER
    );
  }

  return (
    "Blood donation is a safe, simple process that usually takes about 30–45 minutes total (with the actual blood draw taking only 8–10 minutes). You can ask me about donor eligibility, how to prepare before donating, aftercare tips, or blood group compatibility!" +
    MEDICAL_DISCLAIMER
  );
}

export async function askBloodChatbot(
  req: Request,
  res: Response
): Promise<void> {
  const body = req.body as Record<string, unknown>;
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if (!message) {
    throw new AppError(400, "Please enter a question to ask the assistant.");
  }

  if (message.length > 1000) {
    throw new AppError(400, "Message is too long (max 1000 characters).");
  }

  if (env.geminiApiKey) {
    try {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
      const response = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: message }],
            },
          ],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 350,
          },
        }),
      });

      if (response.ok) {
        const json = (await response.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const aiText =
          json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (aiText) {
          const finalReply = aiText.toLowerCase().includes("healthcare")
            ? aiText
            : `${aiText}${MEDICAL_DISCLAIMER}`;

          res.status(200).json({
            ok: true,
            data: { reply: finalReply, source: "gemini" },
          });
          return;
        }
      }
    } catch {
      // Gracefully fall back to curated blood donation guidance
    }
  }

  res.status(200).json({
    ok: true,
    data: {
      reply: buildFallbackReply(message),
      source: "knowledge-base",
    },
  });
}
