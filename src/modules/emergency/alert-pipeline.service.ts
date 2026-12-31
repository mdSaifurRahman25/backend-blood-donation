import { DONATION_COOLDOWN_DAYS } from "../../utils/phone.js";
import { User } from "../users/user.model.js";
import { AlertLog, type AlertChannel } from "./alert-log.model.js";
import type { IEmergencyRequestDocument } from "./emergency.model.js";

const CHANNEL_COST_BDT: Record<AlertChannel, number> = {
  PUSH: 0,
  TELEGRAM: 0,
  SMS: 0.35,
  WHATSAPP: 0.6,
  IVR: 1.5,
};

/**
 * Matches eligible donors (blood group, district, available, 120-day cooldown safe)
 * and dispatches tiered alerts (Tier 1 Free Push/Telegram -> Tier 2 SMS -> Tier 3 IVR).
 */
export async function dispatchTieredAlerts(
  request: IEmergencyRequestDocument,
  tier: 1 | 2 | 3 = 1
): Promise<{ alertedCount: number; tier: number; estimatedCostBdt: number }> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - DONATION_COOLDOWN_DAYS);

  const alreadyAlerted = await AlertLog.find({
    requestId: request._id,
  }).distinct("donorId");

  const filter: Record<string, unknown> = {
    bloodGroup: request.bloodGroup,
    district: new RegExp(
      `^${request.district.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
      "i"
    ),
    status: "active",
    isAvailable: { $ne: false },
    _id: { $nin: alreadyAlerted },
    $or: [{ lastDonatedAt: null }, { lastDonatedAt: { $lte: cutoff } }],
  };

  if (request.partnerGroupId && tier === 1) {
    filter.partnerGroupId = request.partnerGroupId;
  }

  const batchLimit = tier === 1 ? 15 : tier === 2 ? 10 : 5;
  const donors = await User.find(filter)
    .sort({ reliabilityScore: -1, createdAt: -1 })
    .limit(batchLimit);

  if (donors.length === 0) {
    return { alertedCount: 0, tier, estimatedCostBdt: 0 };
  }

  let estimatedCostBdt = 0;
  const logs = donors.map((donor) => {
    let channel: AlertChannel = "PUSH";
    if (tier === 1) {
      channel = donor.telegramChatId ? "TELEGRAM" : "PUSH";
    } else if (tier === 2) {
      channel = "SMS";
    } else {
      channel = "IVR";
    }
    const costBdt = CHANNEL_COST_BDT[channel];
    estimatedCostBdt += costBdt;

    return {
      requestId: request._id,
      requestCode: request.requestCode,
      donorId: donor._id,
      donorName: donor.name,
      channel,
      tier,
      status: "SENT" as const,
      costBdt,
      sentAt: new Date(),
      respondedAt: null,
    };
  });

  await AlertLog.insertMany(logs);

  return {
    alertedCount: logs.length,
    tier,
    estimatedCostBdt: Number(estimatedCostBdt.toFixed(2)),
  };
}
