import { prisma } from "../config/prisma.js";
import { generateOtpCode, hashOtp, safeEqualHex } from "../utils/otp.js";
import { sendOtpEmail } from "./email.service.js";

export const OTP_PURPOSE = {
  EMAIL_VERIFY: "EMAIL_VERIFY",
  PASSWORD_RESET: "PASSWORD_RESET",
};

const OTP_TTL_MS = 10 * 60 * 1000;   // 10 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 1 new code per minute
const MAX_ATTEMPTS = 5;

// Creates a code, invalidates older codes for the same purpose, and emails it.
// Throws a 429 error if a code was sent too recently.
export const issueOtp = async (user, purpose) => {
  const latest = await prisma.otp.findFirst({
    where: { userId: user.id, purpose },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });

  if (latest && Date.now() - latest.createdAt.getTime() < RESEND_COOLDOWN_MS) {
    throw Object.assign(new Error("Please wait a minute before requesting another code"), {
      status: 429,
    });
  }

  const code = generateOtpCode();

  // Old codes and the new code are written together, so there's never more than one active code
  await prisma.$transaction([
    prisma.otp.updateMany({
      where: { userId: user.id, purpose, usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.otp.create({
      data: {
        userId: user.id,
        purpose,
        codeHash: hashOtp(user.id, purpose, code),
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    }),
  ]);

  // Never log the code itself
  await sendOtpEmail({ to: user.email, name: user.name, code, purpose });
};

// Returns true only for a valid, unused, unexpired code.
export const verifyOtp = async (userId, purpose, code) => {
  const otp = await prisma.otp.findFirst({
    where: { userId, purpose, usedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (!otp || otp.expiresAt < new Date() || otp.attempts >= MAX_ATTEMPTS) {
    return false;
  }

  if (!safeEqualHex(otp.codeHash, hashOtp(userId, purpose, code))) {
    await prisma.otp.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    return false;
  }

  // Mark as used only if it's still unused. This blocks two parallel requests
  // from both succeeding with the same code.
  const { count } = await prisma.otp.updateMany({
    where: { id: otp.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  return count === 1;
};