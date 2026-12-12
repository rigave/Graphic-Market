import dotenv from "dotenv";
dotenv.config();

// Cloudflare R2 speaks the S3 API. The endpoint is derived from the account ID
// unless R2_ENDPOINT is set explicitly (useful for testing or a proxy).
const accountId = process.env.R2_ACCOUNT_ID?.trim() ?? "";
const endpoint =
  process.env.R2_ENDPOINT?.trim() ||
  (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");

const missing = [];
if (!endpoint) missing.push("R2_ACCOUNT_ID (or R2_ENDPOINT)");
if (!process.env.R2_ACCESS_KEY_ID) missing.push("R2_ACCESS_KEY_ID");
if (!process.env.R2_SECRET_ACCESS_KEY) missing.push("R2_SECRET_ACCESS_KEY");
if (!process.env.R2_BUCKET) missing.push("R2_BUCKET");

if (missing.length) {
  console.error(
    [
      `❌ Missing Cloudflare R2 environment variables: ${missing.join(", ")}`,
      "",
      "Create a bucket and an R2 API token in Cloudflare:",
      "  R2 → Overview → Create bucket          -> R2_BUCKET",
      "  R2 → Manage R2 API Tokens → Object Read & Write -> R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY",
      "  The account ID is in the dashboard URL or Workers & Pages → Account details.",
      "",
      "Optional: R2_PUBLIC_BASE_URL (custom domain or https://pub-….r2.dev) to",
      "serve previews and avatars without signed URLs.",
    ].join("\n"),
  );
  process.exit(1);
}

export const r2 = {
  endpoint,
  // "auto" is Cloudflare's recommendation; S3 clients still require a value.
  region: process.env.R2_REGION?.trim() || "auto",
  accessKeyId: process.env.R2_ACCESS_KEY_ID,
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  bucket: process.env.R2_BUCKET,
  // Trailing slashes would produce "//" in object URLs.
  publicBaseUrl: (process.env.R2_PUBLIC_BASE_URL || "").replace(/\/+$/, ""),
};
