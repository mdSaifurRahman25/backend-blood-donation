import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT.js";
import {
  createFundingPayment,
  handleSslCancel,
  handleSslFail,
  handleSslSuccess,
  listFunds,
} from "./fund.controller.js";

const router = Router();

router.get("/", verifyJWT, listFunds);
router.post("/create-payment", verifyJWT, createFundingPayment);
router.post("/sslcommerz/success/:tranId", handleSslSuccess);
router.post("/sslcommerz/fail/:tranId", handleSslFail);
router.post("/sslcommerz/cancel/:tranId", handleSslCancel);

export default router;
