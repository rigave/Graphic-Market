import dotenv from "dotenv";
dotenv.config();

const required = [
  "DATABASE_URL",
  "DIRECT_URL",
  "JWT_ACCESS_SECRET",
  "JWT_REFRESH_SECRET",
  "OTP_SECRET",
];
const missing = required.filter((key) => !process.env[key]);

if (missing.length) {
  console.error(`❌ Missing environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

const port = process.env.PORT || 5000;
const nodeEnv = process.env.NODE_ENV || "development";

// CLIENT_URL can hold one origin; CORS_ORIGINS holds extra allowed origins
// (comma separated), e.g. Vercel preview deployments.
const parseOrigins = (value) =>
  (value || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

const configuredOrigins = parseOrigins(process.env.CLIENT_URL);
const extraOrigins = parseOrigins(process.env.CORS_ORIGINS);
const clientUrls = [
  ...new Set(
    configuredOrigins.length
      ? [...configuredOrigins, ...extraOrigins]
      : ["http://localhost:5173", ...extraOrigins],
  ),
];

export const env = {
  port,
  nodeEnv,
  // First origin is used for Google/OAuth redirects and post-login navigation.
  clientUrl: clientUrls[0],
  clientUrls,
  cookieSecure: nodeEnv === "production",

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpires: process.env.JWT_ACCESS_EXPIRES || "15m",
    refreshExpires: process.env.JWT_REFRESH_EXPIRES || "7d",
  },

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    redirectUri:
      process.env.GOOGLE_REDIRECT_URI ||
      `http://localhost:${port}/api/auth/google/callback`,
  },

  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || "",
    keySecret: process.env.RAZORPAY_KEY_SECRET || "",
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",
  },

  ai: {
    cfAccountId: process.env.CF_ACCOUNT_ID || "",
    cfApiToken: process.env.CF_API_TOKEN || "",
    hfToken: process.env.HF_TOKEN || "",
    freeDailyLimit: Number(process.env.AI_FREE_DAILY_LIMIT || 3),
    subscriberDailyLimit: Number(process.env.AI_SUBSCRIBER_DAILY_LIMIT || 20),
  },
};
