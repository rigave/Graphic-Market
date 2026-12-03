import Razorpay from "razorpay";
import { env } from "./env.js";

const { keyId, keySecret } = env.razorpay;

// Keep the API bootable when payments are not configured yet. Handlers return
// 503 until both keys are present, instead of crashing at import time.
export const razorpay =
  keyId && keySecret ? new Razorpay({ key_id: keyId, key_secret: keySecret }) : null;

// Public key: safe to send to the browser for Checkout.
export const RAZORPAY_KEY_ID = keyId;
