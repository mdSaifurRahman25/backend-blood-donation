import crypto from "node:crypto";
import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import type { AuthenticatedRequest } from "../../middlewares/verifyJWT.js";
import { AppError } from "../../utils/AppError.js";
import { Fund } from "./fund.model.js";

export async function listFunds(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  const skip = (page - 1) * limit;

  const filter = { status: "paid" as const };
  const [funds, total, totalAgg] = await Promise.all([
    Fund.find(filter).sort({ fundingDate: -1 }).skip(skip).limit(limit),
    Fund.countDocuments(filter),
    Fund.aggregate<{ totalAmount: number }>([
      { $match: filter },
      { $group: { _id: null, totalAmount: { $sum: "$amount" } } },
    ]),
  ]);

  res.status(200).json({
    ok: true,
    data: {
      funds,
      totalFundingAmount: totalAgg[0]?.totalAmount ?? 0,
    },
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function createFundingPayment(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }

  const body = req.body as Record<string, unknown>;
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount < 10) {
    throw new AppError(400, "Please enter a valid amount (minimum 10 BDT)");
  }

  const transactionId = `BLD-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  await Fund.create({
    userId: req.user._id,
    userName: req.user.name,
    userEmail: req.user.email,
    amount,
    currency: "BDT",
    transactionId,
    paymentMethod: "sslcommerz",
    status: "pending",
    fundingDate: new Date(),
  });

  if (!env.sslcommerzStoreId || !env.sslcommerzStorePassword) {
    throw new AppError(
      503,
      "SSLCommerz payment gateway is not configured yet. Please set SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWORD in backend/.env."
    );
  }

  const sslUrl = env.sslcommerzIsLive
    ? "https://securepay.sslcommerz.com/gwprocess/v4/api.php"
    : "https://sandbox.sslcommerz.com/gwprocess/v4/api.php";

  const payload = new URLSearchParams({
    store_id: env.sslcommerzStoreId,
    store_passwd: env.sslcommerzStorePassword,
    total_amount: String(amount),
    currency: "BDT",
    tran_id: transactionId,
    success_url: `${env.serverUrl}/api/funds/sslcommerz/success/${transactionId}`,
    fail_url: `${env.serverUrl}/api/funds/sslcommerz/fail/${transactionId}`,
    cancel_url: `${env.serverUrl}/api/funds/sslcommerz/cancel/${transactionId}`,
    ipn_url: `${env.serverUrl}/api/funds/sslcommerz/ipn`,
    shipping_method: "NO",
    product_name: "BloodLink Community Funding",
    product_category: "Charity",
    product_profile: "non-physical-goods",
    cus_name: req.user.name,
    cus_email: req.user.email,
    cus_add1: `${req.user.upazila}, ${req.user.district}`,
    cus_city: req.user.district,
    cus_country: "Bangladesh",
    cus_phone: "01700000000",
  });

  const gatewayRes = await fetch(sslUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: payload.toString(),
  });

  const gatewayJson = (await gatewayRes.json()) as {
    status?: string;
    GatewayPageURL?: string;
    failedreason?: string;
  };

  if (!gatewayRes.ok || gatewayJson.status !== "SUCCESS" || !gatewayJson.GatewayPageURL) {
    await Fund.findOneAndUpdate({ transactionId }, { $set: { status: "failed" } });
    throw new AppError(
      502,
      gatewayJson.failedreason || "Failed to initialize SSLCommerz payment session"
    );
  }

  res.status(200).json({
    ok: true,
    data: {
      gatewayUrl: gatewayJson.GatewayPageURL,
      transactionId,
    },
  });
}

export async function handleSslSuccess(
  req: Request,
  res: Response
): Promise<void> {
  const tranId = String(req.params.tranId ?? "");
  if (tranId) {
    await Fund.findOneAndUpdate(
      { transactionId: tranId },
      { $set: { status: "paid", fundingDate: new Date() } }
    );
  }
  res.redirect(
    `${env.primaryClientUrl}/funding/success?tranId=${encodeURIComponent(tranId)}`
  );
}

export async function handleSslFail(
  req: Request,
  res: Response
): Promise<void> {
  const tranId = String(req.params.tranId ?? "");
  if (tranId) {
    await Fund.findOneAndUpdate(
      { transactionId: tranId },
      { $set: { status: "failed" } }
    );
  }
  res.redirect(
    `${env.primaryClientUrl}/funding/fail?tranId=${encodeURIComponent(tranId)}&reason=failed`
  );
}

export async function handleSslCancel(
  req: Request,
  res: Response
): Promise<void> {
  const tranId = String(req.params.tranId ?? "");
  if (tranId) {
    await Fund.findOneAndUpdate(
      { transactionId: tranId },
      { $set: { status: "canceled" } }
    );
  }
  res.redirect(
    `${env.primaryClientUrl}/funding/fail?tranId=${encodeURIComponent(tranId)}&reason=canceled`
  );
}
