import { env } from "../../config/env.js";

export interface VisionVerificationResult {
  isValidSlip: boolean;
  detectedBloodGroup: string;
  confidence: number;
  note: string;
}

/**
 * Verifies an uploaded hospital blood requisition slip using Gemini Vision API.
 * Falls back cleanly to PENDING_REVIEW if no API key or network error occurs.
 */
export async function verifyHospitalSlipWithAI(
  slipImageUrl: string,
  expectedBloodGroup: string
): Promise<VisionVerificationResult> {
  if (!slipImageUrl) {
    return {
      isValidSlip: false,
      detectedBloodGroup: "UNKNOWN",
      confidence: 0,
      note: "No hospital slip uploaded — requires manual coordinator review.",
    };
  }

  if (!env.geminiApiKey) {
    return {
      isValidSlip: false,
      detectedBloodGroup: expectedBloodGroup,
      confidence: 0.5,
      note: "Hospital slip received — queued for coordinator review.",
    };
  }

  try {
    const imgRes = await fetch(slipImageUrl);
    if (!imgRes.ok) {
      throw new Error("Unable to download slip image");
    }
    const contentType = imgRes.headers.get("content-type") || "image/jpeg";
    const buffer = Buffer.from(await imgRes.arrayBuffer());
    const base64Data = buffer.toString("base64");

    const prompt = `Analyze this image. Is it a genuine hospital blood requisition slip, lab report, or doctor's prescription requesting blood?
Return STRICT JSON only with keys:
{ "is_valid_slip": boolean, "detected_blood_group": string (one of A+, A-, B+, B-, AB+, AB-, O+, O-, or UNKNOWN), "confidence": number (0 to 1), "note": string (1 short sentence) }`;

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
    const aiRes = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              { inlineData: { mimeType: contentType, data: base64Data } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!aiRes.ok) {
      throw new Error(`Gemini Vision HTTP ${aiRes.status}`);
    }

    const json = (await aiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const parsed = JSON.parse(rawText) as {
      is_valid_slip?: boolean;
      detected_blood_group?: string;
      confidence?: number;
      note?: string;
    };

    return {
      isValidSlip: Boolean(parsed.is_valid_slip),
      detectedBloodGroup: String(parsed.detected_blood_group ?? "UNKNOWN"),
      confidence: Number(parsed.confidence ?? 0.5),
      note: String(parsed.note ?? "AI vision check completed."),
    };
  } catch {
    return {
      isValidSlip: false,
      detectedBloodGroup: expectedBloodGroup,
      confidence: 0.5,
      note: "Hospital slip attached — queued for coordinator review.",
    };
  }
}
