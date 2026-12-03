import bcrypt from "bcryptjs";
import crypto from "crypto";
import { OAuth2Client } from "google-auth-library";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import { verifyRefreshToken } from "../utils/token.js";
import { clearRefreshCookie, REFRESH_COOKIE } from "../utils/cookies.js";
import { sanitizeUser } from "../utils/sanitize.js";
import { issueOtp, verifyOtp, OTP_PURPOSE } from "../services/otp.service.js";
import { issueAuthTokens } from "../services/auth.service.js";

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

const INVALID_CODE = "Invalid or expired code";

// Used when the email doesn't exist, so login takes the same time either way
const DUMMY_HASH = await bcrypt.hash("dummy-password", 12);

// ---------- Email / password ----------

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    return res
      .status(409)
      .json({ success: false, message: "Email already registered" });
  }

  const hashed = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: { name, email, password: hashed },
  });

  // For new registrations, send email verification OTP instead of logging in directly
  try {
    await issueOtp(user, "EMAIL_VERIFY");
  } catch (err) {
    // 429 = code was sent recently, but this shouldn't happen for new users
    if (err.status !== 429) console.error("Failed to send verification email:", err.message);
  }

  res
    .status(201)
    .json({ success: true, data: { user: sanitizeUser(user), requiresVerification: true, email: user.email } });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await prisma.user.findUnique({ where: { email } });
  // Same message for "no user" and "wrong password" to avoid user enumeration
  const valid = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);

  if (!user || !valid) {
    // One message for every case, so it doesn't reveal whether the email exists
    return res.status(401).json({
      success: false,
      message:
        "Invalid email or password. If you signed up with Google, use the Google button.",
    });
  }

  // Unverified accounts get a code and no tokens yet
  if (!user.emailVerified) {
    try {
      await issueOtp(user, "EMAIL_VERIFY");
    } catch (err) {
      // 429 = code was sent recently. Still show the verify screen, so the user can enter the code they already have.
      if (err.status !== 429) throw err;
    }
    return res.json({
      success: true,
      data: { requiresVerification: true, email: user.email },
    });
  }

  const accessToken = issueAuthTokens(res, user);
  res.json({ success: true, data: { user: sanitizeUser(user), accessToken } });
});

// POST /auth/verify-email  { email, code }
export const verifyEmail = asyncHandler(async (req, res) => {
  const { email, code } = req.body;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(400).json({ success: false, message: INVALID_CODE });

  if (user.emailVerified) {
    return res.status(400).json({ success: false, message: "Email is already verified. Please log in." });
  }

  const ok = await verifyOtp(user.id, "EMAIL_VERIFY", code);
  if (!ok) return res.status(400).json({ success: false, message: INVALID_CODE });

  const verified = await prisma.user.update({
    where: { id: user.id },
    data: { emailVerified: true, emailVerifiedAt: new Date() },
  });

  // Now that the email is confirmed, log the user in
  const accessToken = issueAuthTokens(res, verified);
  res.json({ success: true, data: { user: sanitizeUser(verified), accessToken } });
});

// POST /auth/resend-verification  { email }
// Always returns the same response so it can't reveal which emails exist
export const resendVerification = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { email: req.body.email } });

  if (user && !user.emailVerified) {
    try {
      await issueOtp(user, "EMAIL_VERIFY");
    } catch (err) {
      if (err.status !== 429) console.error("Resend verification failed:", err.message);
    }
  }

  res.json({
    success: true,
    message: "If that account needs verification, a new code has been sent.",
  });
});

// POST /auth/forgot-password  { email }
// Same response whether or not the account exists
export const forgotPassword = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { email: req.body.email } });

  if (user) {
    try {
      await issueOtp(user, "PASSWORD_RESET");
    } catch (err) {
      if (err.status !== 429) console.error("Forgot password email failed:", err.message);
    }
  }

  res.json({
    success: true,
    message: "If an account exists for that email, a reset code has been sent.",
  });
});

// POST /auth/reset-password  { email, code, newPassword }
export const resetPassword = asyncHandler(async (req, res) => {
  const { email, code, newPassword } = req.body;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(400).json({ success: false, message: INVALID_CODE });

  const ok = await verifyOtp(user.id, "PASSWORD_RESET", code);
  if (!ok) return res.status(400).json({ success: false, message: INVALID_CODE });

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        password: passwordHash,
        // Proving access to the inbox also verifies the email
        emailVerified: true,
        emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
        // Invalidates every access and refresh token issued before now
        tokenVersion: { increment: 1 },
      },
    }),
    // Expire any other reset codes still active for this user
    prisma.otp.updateMany({
      where: { userId: user.id, purpose: "PASSWORD_RESET", usedAt: null },
      data: { usedAt: new Date() },
    }),
  ]);

  clearRefreshCookie(res); // remove the refresh cookie from this browser

  res.json({ success: true, message: "Password updated. Please log in with your new password." });
});

// ---------- Session ----------

export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) {
    return res
      .status(401)
      .json({ success: false, message: "No refresh token" });
  }

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    clearRefreshCookie(res);
    return res
      .status(401)
      .json({ success: false, message: "Invalid or expired refresh token" });
  }

  const user = await prisma.user.findUnique({
    where: { id: Number(payload.sub) },
  });
  if (!user) {
    clearRefreshCookie(res);
    return res
      .status(401)
      .json({ success: false, message: "User no longer exists" });
  }

  // A password change or role change bumps tokenVersion. Old refresh tokens
  // must stop working too, not just their access tokens.
  if (payload.tv !== user.tokenVersion) {
    clearRefreshCookie(res);
    return res
      .status(401)
      .json({ success: false, message: "Session expired. Please log in again." });
  }

  // Rotates the refresh cookie and returns a new access token
  const accessToken = issueAuthTokens(res, user);
  res.json({
    success: true,
    data: { user: sanitizeUser(user), accessToken },
  });
});

export const logout = (req, res) => {
  clearRefreshCookie(res);
  res.json({ success: true, message: "Logged out" });
};

export const me = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user)
    return res.status(404).json({ success: false, message: "User not found" });
  res.json({ success: true, data: sanitizeUser(user) });
});

// ---------- Google OAuth2 ----------

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";

const requireGoogleConfig = (res) => {
  if (!env.google.clientId || !env.google.clientSecret) {
    res
      .status(500)
      .json({ success: false, message: "Google OAuth is not configured" });
    return false;
  }
  return true;
};

// Step 1: redirect the user to Google
export const googleLogin = (req, res) => {
  if (!requireGoogleConfig(res)) return;

  // Random state protects against CSRF; it is verified in the callback
  const state = crypto.randomBytes(16).toString("hex");
  res.cookie("oauth_state", state, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: "lax",
    maxAge: 10 * 60 * 1000,
    path: "/api/auth/google",
  });

  const params = new URLSearchParams({
    client_id: env.google.clientId,
    redirect_uri: env.google.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });

  res.redirect(`${GOOGLE_AUTH_URL}?${params.toString()}`);
};

// Step 2: Google redirects back here with ?code=...&state=...
export const googleCallback = asyncHandler(async (req, res) => {
  if (!requireGoogleConfig(res)) return;

  const failRedirect = (reason) =>
    res.redirect(`${env.clientUrl}/login?error=${encodeURIComponent(reason)}`);

  const { code, state, error } = req.query;
  const savedState = req.cookies?.oauth_state;
  res.clearCookie("oauth_state", { path: "/api/auth/google" });

  if (error) return failRedirect(error);
  if (!code || !state || state !== savedState)
    return failRedirect("invalid_state");

  // Exchange the code for an access token
  const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: String(code),
      client_id: env.google.clientId,
      client_secret: env.google.clientSecret,
      redirect_uri: env.google.redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) return failRedirect("token_exchange_failed");
  const { access_token: googleAccessToken } = await tokenRes.json();

  // Fetch the user's profile
  const infoRes = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${googleAccessToken}` },
  });
  if (!infoRes.ok) return failRedirect("userinfo_failed");
  const profile = await infoRes.json(); // { sub, email, email_verified, name, picture }

  if (!profile.email || !profile.email_verified)
    return failRedirect("email_not_verified");

  // Prefer the Google ID, so a changed Google email still finds the same user.
  // Falling back to the email links an existing email/password account.
  let user = await prisma.user.findUnique({
    where: { googleId: profile.sub },
  });
  if (!user) {
    user = await prisma.user.findUnique({
      where: { email: profile.email.toLowerCase() },
    });
  }

  if (user) {
    // A different Google account must not attach itself to an existing email
    if (user.googleId && user.googleId !== profile.sub) {
      return failRedirect("email_linked_to_another_google_account");
    }
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        googleId: profile.sub,
        avatar: profile.picture ?? user.avatar,
        emailVerified: true,
        emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
      },
    });
  } else {
    user = await prisma.user.create({
      data: {
        name: profile.name || profile.email.split("@")[0],
        email: profile.email.toLowerCase(),
        googleId: profile.sub,
        avatar: profile.picture ?? null,
        emailVerified: true,
        emailVerifiedAt: new Date(),
      },
    });
  }

  // Set the refresh cookie, then send the user to the frontend.
  // The frontend calls POST /api/auth/refresh to get an access token.
  issueAuthTokens(res, user);
  res.redirect(`${env.clientUrl}/auth/success`);
});

// ---------- Google Identity Services (ID token) ----------
// The browser button returns a signed ID token; there is no redirect and no
// client secret in the browser. The redirect flow above is kept for old links.

const googleClient = env.google.clientId
  ? new OAuth2Client(env.google.clientId)
  : null;

// POST /auth/google  { credential }
export const googleIdTokenLogin = asyncHandler(async (req, res) => {
  if (!googleClient) {
    return res
      .status(503)
      .json({ success: false, message: "Google sign-in is not configured" });
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: req.body.credential,
      audience: env.google.clientId, // rejects tokens issued for another app
    });
    payload = ticket.getPayload();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Google sign-in failed. Please try again.",
    });
  }

  const { sub: googleId, email, email_verified, name, picture } = payload;

  if (!email || !email_verified) {
    return res.status(401).json({
      success: false,
      message: "That Google account has no verified email.",
    });
  }

  const normalizedEmail = email.toLowerCase();

  // Prefer the Google ID, so a changed Google email still finds the same user.
  // Falling back to the email links a password account instead of duplicating it.
  let user = await prisma.user.findUnique({ where: { googleId } });
  if (!user) {
    user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  }

  if (user) {
    // A different Google account must not attach itself to an existing email
    if (user.googleId && user.googleId !== googleId) {
      return res.status(409).json({
        success: false,
        message: "This email is linked to another Google account.",
      });
    }
    // Link Google to an existing email/password account and mark it verified
    if (!user.googleId || !user.emailVerified) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId,
          emailVerified: true,
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
          avatar: user.avatar ?? picture ?? null,
        },
      });
    }
  } else {
    user = await prisma.user.create({
      data: {
        name: name ?? normalizedEmail.split("@")[0],
        email: normalizedEmail,
        googleId,
        avatar: picture ?? null,
        emailVerified: true, // Google already verified it
        emailVerifiedAt: new Date(),
      },
    });
  }

  const accessToken = issueAuthTokens(res, user);
  res.json({ success: true, data: { user: sanitizeUser(user), accessToken } });
});