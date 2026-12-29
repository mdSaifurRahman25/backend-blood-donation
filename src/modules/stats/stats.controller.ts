import type { Response } from "express";
import type { AuthenticatedRequest } from "../../middlewares/verifyJWT.js";
import { User } from "../users/user.model.js";
import { DonationRequest } from "../donations/donation.model.js";
import { Fund } from "../funding/fund.model.js";

export async function getDashboardStats(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const now = new Date();
  const fourteenDaysAgo = new Date(now);
  fourteenDaysAgo.setDate(now.getDate() - 14);

  const twelveWeeksAgo = new Date(now);
  twelveWeeksAgo.setDate(now.getDate() - 84);

  const twelveMonthsAgo = new Date(now);
  twelveMonthsAgo.setMonth(now.getMonth() - 12);

  const [
    totalDonors,
    totalBloodDonationRequests,
    fundingAgg,
    dailyRequests,
    weeklyRequests,
    monthlyRequests,
  ] = await Promise.all([
    User.countDocuments({ role: "donor" }),
    DonationRequest.countDocuments(),
    Fund.aggregate<{ totalAmount: number }>([
      { $match: { status: "paid" } },
      { $group: { _id: null, totalAmount: { $sum: "$amount" } } },
    ]),
    DonationRequest.aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $gte: fourteenDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    DonationRequest.aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $gte: twelveWeeksAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-W%V", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    DonationRequest.aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $gte: twelveMonthsAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  res.status(200).json({
    ok: true,
    data: {
      totalDonors,
      totalFunding: fundingAgg[0]?.totalAmount ?? 0,
      totalBloodDonationRequests,
      charts: {
        daily: dailyRequests.map((item) => ({
          label: item._id,
          requests: item.count,
        })),
        weekly: weeklyRequests.map((item) => ({
          label: item._id,
          requests: item.count,
        })),
        monthly: monthlyRequests.map((item) => ({
          label: item._id,
          requests: item.count,
        })),
      },
    },
  });
}
