/**
 * Normalizes Bangladeshi mobile numbers to `+8801XXXXXXXXX` format.
 * Accepts `01XXXXXXXXX`, `8801XXXXXXXXX`, or `+8801XXXXXXXXX`.
 */
export function normalizeBdPhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-()]/g, "").trim();
  if (!cleaned) return null;

  if (/^01[3-9]\d{8}$/.test(cleaned)) {
    return `+88${cleaned}`;
  }
  if (/^8801[3-9]\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^\+8801[3-9]\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

/**
 * Masks a phone number for public views (`+88017****1234`).
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  if (phone.length < 8) return "****";
  return `${phone.slice(0, 6)}****${phone.slice(-3)}`;
}

export const DONATION_COOLDOWN_DAYS = 120;

/**
 * Returns whether a donor is eligible based on the 120-day cooldown rule.
 */
export function getCooldownInfo(lastDonatedAt: Date | string | null | undefined): {
  isEligible: boolean;
  daysRemaining: number;
  nextEligibleDate: string | null;
} {
  if (!lastDonatedAt) {
    return { isEligible: true, daysRemaining: 0, nextEligibleDate: null };
  }

  const lastDate = new Date(lastDonatedAt);
  if (Number.isNaN(lastDate.getTime())) {
    return { isEligible: true, daysRemaining: 0, nextEligibleDate: null };
  }

  const nextDate = new Date(lastDate);
  nextDate.setDate(nextDate.getDate() + DONATION_COOLDOWN_DAYS);

  const diffMs = nextDate.getTime() - Date.now();
  if (diffMs <= 0) {
    return { isEligible: true, daysRemaining: 0, nextEligibleDate: null };
  }

  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return {
    isEligible: false,
    daysRemaining,
    nextEligibleDate: nextDate.toISOString().slice(0, 10),
  };
}
