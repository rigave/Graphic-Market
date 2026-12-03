import { z } from "zod";

export const createOrderSchema = z.object({
  planId: z.enum(["starter", "pro", "premium"]),
});

export const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(1, "razorpay_order_id is required"),
  razorpay_payment_id: z.string().min(1, "razorpay_payment_id is required"),
  razorpay_signature: z.string().min(1, "razorpay_signature is required"),
});

// The browser reports a failed checkout attempt. The webhook remains the
// source of truth, but this keeps the row accurate without a public webhook.
export const failedPaymentSchema = z.object({
  razorpay_order_id: z.string().min(1, "razorpay_order_id is required"),
  razorpay_payment_id: z.string().min(1).optional(),
  reason: z.string().max(500).optional(),
});
