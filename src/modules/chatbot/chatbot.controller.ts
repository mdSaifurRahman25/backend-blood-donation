import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";

const MEDICAL_DISCLAIMER_EN =
  "\n\nDisclaimer: This guidance is for general blood donation education only and is not a substitute for professional medical advice. Always consult a qualified healthcare professional before donating.";

const MEDICAL_DISCLAIMER_BN =
  "\n\nসতর্কতা: এই তথ্য শুধুমাত্র সাধারণ রক্তদান সচেতনতার জন্য। রক্তদানের আগে সর্বদা একজন যোগ্য চিকিৎসক বা ব্লাড ব্যাংক বিশেষজ্ঞের পরামর্শ নিন।";

const SYSTEM_PROMPT = `You are BloodLink Assistant, a friendly, concise AI assistant dedicated to blood donation guidance (eligibility, age/weight requirements, donation interval, preparation before donating, what happens during donation, aftercare, and blood type compatibility).
- ALWAYS reply in the same language the user writes in (reply in natural Bengali if the user writes in Bengali, or English if in English).
- If the user greets you (e.g. "Hi", "কেমন আছেন?"), greet them warmly and briefly mention how you can help with blood donation questions.
- Keep responses clear, empathetic, and concise (3-5 sentences or short bullet points).
- Never diagnose medical conditions. Always include a short reminder to consult a healthcare professional or blood bank staff before donating.`;

const GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.0-flash-lite",
  "gemini-2.0-flash",
];

function isBengaliText(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

function buildFallbackReply(message: string): string {
  const q = message.toLowerCase();
  const bn = isBengaliText(message);

  if (bn) {
    if (q.includes("কেমন") || q.includes("হ্যালো") || q.includes("সালাম")) {
      return (
        "আমি ভালো আছি, ধন্যবাদ! আমি BloodLink AI অ্যাসিস্ট্যান্ট। রক্তদানের যোগ্যতা, রক্তদানের আগে-পরের প্রস্তুতি, কিংবা ব্লাড গ্রুপ ম্যাচিং নিয়ে যেকোনো প্রশ্ন করতে পারেন।" +
        MEDICAL_DISCLAIMER_BN
      );
    }
    return (
      "রক্তদান একটি নিরাপদ ও মহৎ প্রক্রিয়া—সাধারণত ১৮–৬০ বছর বয়সী ও ৫০+ কেজি ওজনের সুস্থ ব্যক্তি প্রতি ৩–৪ মাস পরপর রক্তদান করতে পারেন। রক্তদানের আগে পর্যাপ্ত পানি পান করুন ও পুষ্টিকর খাবার খান।" +
      MEDICAL_DISCLAIMER_BN
    );
  }

  if (
    q.includes("eligib") ||
    q.includes("who can") ||
    q.includes("age") ||
    q.includes("weight")
  ) {
    return (
      "General blood donation eligibility guidelines:\n" +
      "• Age: Typically 18–60 years old (healthy adults).\n" +
      "• Weight: At least 50 kg (110 lbs).\n" +
      "• Health: Feeling well on donation day with normal hemoglobin and blood pressure.\n" +
      "• Interval: Wait at least 3–4 months (90–120 days) between whole-blood donations." +
      MEDICAL_DISCLAIMER_EN
    );
  }

  if (
    q.includes("before") ||
    q.includes("prepar") ||
    q.includes("eat") ||
    q.includes("drink")
  ) {
    return (
      "How to prepare before donating blood:\n" +
      "• Eat a healthy, iron-rich meal 2–3 hours before donating (avoid very fatty foods).\n" +
      "• Drink plenty of water (2–3 extra glasses) before your appointment.\n" +
      "• Get a good night's sleep and wear a shirt with sleeves that roll up easily." +
      MEDICAL_DISCLAIMER_EN
    );
  }

  if (
    q.includes("after") ||
    q.includes("care") ||
    q.includes("recover") ||
    q.includes("dizzy")
  ) {
    return (
      "Aftercare tips following blood donation:\n" +
      "• Rest for 10–15 minutes and enjoy a light snack and fluids.\n" +
      "• Keep the bandage on for at least 4–6 hours and avoid heavy lifting for 24 hours.\n" +
      "• Stay hydrated over the next 24–48 hours; if you feel lightheaded, sit or lie down immediately." +
      MEDICAL_DISCLAIMER_EN
    );
  }

  if (
    q.includes("type") ||
    q.includes("compatib") ||
    q.includes("o-") ||
    q.includes("ab+")
  ) {
    return (
      "Quick blood type compatibility overview:\n" +
      "• O- is the universal red blood cell donor (can donate red cells to almost any blood group).\n" +
      "• AB+ is the universal red blood cell recipient.\n" +
      "• Hospitals always perform cross-matching before any transfusion to ensure safety." +
      MEDICAL_DISCLAIMER_EN
    );
  }

  return (
    "Blood donation is a safe, simple process that usually takes about 30–45 minutes total (with the actual blood draw taking only 8–10 minutes). You can ask me about donor eligibility, how to prepare before donating, aftercare tips, or blood group compatibility!" +
    MEDICAL_DISCLAIMER_EN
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
    for (const model of GEMINI_MODELS) {
      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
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
              maxOutputTokens: 400,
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
            const bn = isBengaliText(message);
            const hasDisclaimer =
              aiText.toLowerCase().includes("healthcare") ||
              aiText.toLowerCase().includes("medical") ||
              aiText.includes("চিকিৎসক") ||
              aiText.includes("ডাক্তার");
            const finalReply = hasDisclaimer
              ? aiText
              : `${aiText}${bn ? MEDICAL_DISCLAIMER_BN : MEDICAL_DISCLAIMER_EN}`;

            res.status(200).json({
              ok: true,
              data: { reply: finalReply, source: model },
            });
            return;
          }
        } else {
          console.warn(
            `Gemini model ${model} returned status ${response.status}`
          );
        }
      } catch (err) {
        console.warn(`Gemini model ${model} call failed:`, err);
      }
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
