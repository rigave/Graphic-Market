import crypto from "crypto";

// Cryptographically random 6-digit code, zero-padded ("004821")
export const generateOtpCode = () =>
  crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");

// HMAC with a server secret. Binding the hash to user and purpose stops a code
// from one flow being reused in another.
export const hashOtp = (userId, purpose, code) =>
  crypto
    .createHmac("sha256", process.env.OTP_SECRET)
    .update(`${userId}:${purpose}:${code}`)
    .digest("hex");

export const safeEqualHex = (a, b) => {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};