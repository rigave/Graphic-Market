/**
 * Checks the Google ID-token endpoint's guards without a real Google token.
 * A live Google account is still needed to confirm the happy path.
 *
 *   node scripts/test-google-e2e.mjs
 */
import { prisma } from "../src/config/prisma.js";

const API = process.env.API_URL || "http://localhost:5000/api";
const results = [];

const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const request = async (method, path, body) => {
  const res = await fetch(`${API}${path}`, {
    method,
    redirect: "manual",
    headers: body ? { "Content-Type": "application/json" } : {},
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    // no body
  }
  return { status: res.status, body: json, location: res.headers.get("location") };
};

async function main() {
  const stamp = Date.now();
  const email = `google-e2e-${stamp}@example.com`;

  // Google-only account: no password
  const user = await prisma.user.create({
    data: {
      name: "Google E2E",
      email,
      googleId: `google-e2e-${stamp}`,
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  try {
    const passwordLogin = await request("POST", "/auth/login", {
      email,
      password: "anything123",
    });
    check(
      "password login is refused for a Google-only account",
      passwordLogin.status === 401 &&
        passwordLogin.body?.message?.includes("Google"),
      `status ${passwordLogin.status}`,
    );

    const missing = await request("POST", "/auth/google", {});
    check(
      "missing credential is rejected by validation",
      missing.status === 400,
      `status ${missing.status}`,
    );

    const short = await request("POST", "/auth/google", { credential: "too-short" });
    check(
      "short credential is rejected by validation",
      short.status === 400,
      `status ${short.status}`,
    );

    const fake = await request("POST", "/auth/google", {
      credential: "x".repeat(64),
    });
    check(
      "invalid ID token is rejected with 401",
      fake.status === 401,
      `status ${fake.status}`,
    );

    const redirect = await request("GET", "/auth/google");
    check(
      "legacy redirect flow still points at Google",
      redirect.status >= 300 &&
        redirect.status < 400 &&
        redirect.location?.startsWith("https://accounts.google.com/"),
      `status ${redirect.status}`,
    );
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
  }

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  await prisma.$disconnect();
  process.exit(passed === results.length ? 0 : 1);
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
