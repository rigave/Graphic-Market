/**
 * End-to-end checks for the profile API: profile read/update, password changes,
 * refresh-token invalidation, Google-only accounts, and avatar uploads.
 *
 * Run with the backend on :5000:
 *
 *   node scripts/test-profile-e2e.mjs
 */
import bcrypt from "bcryptjs";
import { existsSync } from "fs";
import { unlink } from "fs/promises";
import path from "path";
import { prisma } from "../src/config/prisma.js";
import { signAccessToken } from "../src/utils/token.js";

const API = process.env.API_URL || "http://localhost:5000/api";
const ORIGIN = API.replace(/\/api\/?$/, "");
const ROOT = process.cwd();
const results = [];

const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const request = async (method, url, { body, token, headers = {} } = {}) => {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: {
      ...(body && !(body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
  });

  let json = null;
  try {
    json = await res.json();
  } catch {
    // no body
  }
  return { status: res.status, body: json, headers: res.headers };
};

const cookieFrom = (res) => {
  const list =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie")].filter(Boolean);
  const refresh = list.find((c) => c.startsWith("refreshToken="));
  return refresh ? refresh.split(";")[0] : "";
};

// 1x1 transparent PNG
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII=",
  "base64",
);

const avatarPath = (url) => path.join(ROOT, url.replace(/^\/+/, ""));

async function main() {
  const stamp = Date.now();
  const email = `profile-e2e-${stamp}@example.com`;
  const oldPassword = "OldPass123!";
  const newPassword = "NewPass123!";

  const user = await prisma.user.create({
    data: {
      name: "Profile E2E",
      email,
      password: await bcrypt.hash(oldPassword, 12),
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  const googleUser = await prisma.user.create({
    data: {
      name: "Google Profile E2E",
      email: `profile-e2e-google-${stamp}@example.com`,
      googleId: `profile-e2e-google-${stamp}`,
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  const product = await prisma.product.findFirst({ orderBy: { id: "asc" } });
  const createdEvents = [];
  if (product) {
    for (let i = 0; i < 2; i += 1) {
      createdEvents.push(
        await prisma.productEvent.create({
          data: {
            productId: product.id,
            userId: user.id,
            type: "DOWNLOAD",
            createdAt: new Date(Date.now() - i * 3_600_000),
          },
        }),
      );
    }
  }

  await prisma.aiGeneration.create({
    data: { userId: user.id, prompt: "profile e2e", provider: "cloudflare" },
  });

  const uploaded = [];

  try {
    const noAuth = await request("GET", "/users/me");
    check("profile requires auth", noAuth.status === 401, `status ${noAuth.status}`);

    const login = await request("POST", "/auth/login", {
      body: { email, password: oldPassword },
    });
    const accessToken = login.body?.data?.accessToken;
    const oldCookie = cookieFrom(login);
    check("password login succeeds", login.status === 200 && !!accessToken, `status ${login.status}`);

    const profile = await request("GET", "/users/me", { token: accessToken });
    const p = profile.body?.data;
    check("profile responds", profile.status === 200, `status ${profile.status}`);
    check(
      "profile exposes flags, subscription and stats",
      p?.hasPassword === true &&
        p?.hasGoogle === false &&
        p?.subscription === null &&
        p?.stats?.downloads === 2 &&
        p?.stats?.aiGenerations === 1,
      `downloads=${p?.stats?.downloads} ai=${p?.stats?.aiGenerations}`,
    );
    check(
      "profile never returns password or googleId",
      !("password" in (p ?? {})) && !("googleId" in (p ?? {})),
    );

    const updated = await request("PATCH", "/users/me", {
      token: accessToken,
      body: { name: "Updated Profile E2E" },
    });
    check(
      "name update is saved",
      updated.status === 200 && updated.body?.data?.name === "Updated Profile E2E",
      `status ${updated.status}`,
    );

    const shortName = await request("PATCH", "/users/me", {
      token: accessToken,
      body: { name: "A" },
    });
    check("short name is rejected", shortName.status === 400, `status ${shortName.status}`);

    const wrongCurrent = await request("PATCH", "/users/me/password", {
      token: accessToken,
      body: { currentPassword: "not-the-password", newPassword },
    });
    check("wrong current password is rejected", wrongCurrent.status === 400, `status ${wrongCurrent.status}`);

    const samePassword = await request("PATCH", "/users/me/password", {
      token: accessToken,
      body: { currentPassword: oldPassword, newPassword: oldPassword },
    });
    check("new password must differ", samePassword.status === 400, `status ${samePassword.status}`);

    const changed = await request("PATCH", "/users/me/password", {
      token: accessToken,
      body: { currentPassword: oldPassword, newPassword },
    });
    const newAccessToken = changed.body?.data?.accessToken;
    const newCookie = cookieFrom(changed);
    const after = await prisma.user.findUnique({ where: { id: user.id } });
    check(
      "password change returns a fresh access token and bumps tokenVersion",
      changed.status === 200 &&
        !!newAccessToken &&
        after.tokenVersion === user.tokenVersion + 1,
      `status ${changed.status}`,
    );

    const oldAccess = await request("GET", "/users/me", { token: accessToken });
    check("old access token is rejected", oldAccess.status === 401, `status ${oldAccess.status}`);

    const newAccess = await request("GET", "/users/me", { token: newAccessToken });
    check("new access token still works", newAccess.status === 200, `status ${newAccess.status}`);

    const oldRefresh = await request("POST", "/auth/refresh", {
      headers: { Cookie: oldCookie },
    });
    check("old refresh token is rejected", oldRefresh.status === 401, `status ${oldRefresh.status}`);

    const newRefresh = await request("POST", "/auth/refresh", {
      headers: { Cookie: newCookie },
    });
    check("new refresh token works", newRefresh.status === 200, `status ${newRefresh.status}`);

    const oldLogin = await request("POST", "/auth/login", {
      body: { email, password: oldPassword },
    });
    const newLogin = await request("POST", "/auth/login", {
      body: { email, password: newPassword },
    });
    check("old password no longer logs in", oldLogin.status === 401, `status ${oldLogin.status}`);
    check("new password logs in", newLogin.status === 200, `status ${newLogin.status}`);

    // Google-only accounts can set a password without supplying a current one
    const googleToken = signAccessToken(googleUser);
    const googleProfile = await request("GET", "/users/me", { token: googleToken });
    check(
      "Google-only account reports hasPassword false and hasGoogle true",
      googleProfile.body?.data?.hasPassword === false &&
        googleProfile.body?.data?.hasGoogle === true,
    );

    const googlePassword = await request("PATCH", "/users/me/password", {
      token: googleToken,
      body: { newPassword: "GooglePass123!" },
    });
    check(
      "Google-only account can set a password without currentPassword",
      googlePassword.status === 200,
      `status ${googlePassword.status}`,
    );

    const googleLogin = await request("POST", "/auth/login", {
      body: { email: googleUser.email, password: "GooglePass123!" },
    });
    check("Google account can now log in with email", googleLogin.status === 200, `status ${googleLogin.status}`);

    // Avatar upload and old-file cleanup
    const form = new FormData();
    form.append("avatar", new Blob([PNG], { type: "image/png" }), "avatar.png");
    const upload = await request("POST", "/users/me/avatar", {
      token: newAccessToken,
      body: form,
    });
    const firstAvatar = upload.body?.data?.avatar;
    if (firstAvatar) uploaded.push(firstAvatar);
    check(
      "avatar upload returns a local path",
      upload.status === 201 && firstAvatar?.startsWith("/uploads/avatars/"),
      `status ${upload.status}`,
    );

    if (firstAvatar) {
      const image = await fetch(`${ORIGIN}${firstAvatar}`);
      check(
        "uploaded avatar is served statically",
        image.status === 200 && (image.headers.get("content-type") ?? "").startsWith("image/"),
        `status ${image.status}`,
      );
    }

    const secondForm = new FormData();
    secondForm.append("avatar", new Blob([PNG], { type: "image/png" }), "avatar-2.png");
    const secondUpload = await request("POST", "/users/me/avatar", {
      token: newAccessToken,
      body: secondForm,
    });
    const secondAvatar = secondUpload.body?.data?.avatar;
    if (secondAvatar) uploaded.push(secondAvatar);
    check("second avatar upload succeeds", secondUpload.status === 201, `status ${secondUpload.status}`);
    check(
      "previous local avatar is deleted",
      !!firstAvatar && !!secondAvatar && !existsSync(avatarPath(firstAvatar)),
    );

    const badForm = new FormData();
    badForm.append("avatar", new Blob(["not an image"], { type: "text/plain" }), "bad.txt");
    const badUpload = await request("POST", "/users/me/avatar", {
      token: newAccessToken,
      body: badForm,
    });
    check("non-image avatar is rejected", badUpload.status === 400, `status ${badUpload.status}`);
  } finally {
    for (const url of uploaded) {
      await unlink(avatarPath(url)).catch(() => {});
    }
    if (createdEvents.length) {
      await prisma.productEvent.deleteMany({
        where: { id: { in: createdEvents.map((event) => event.id) } },
      });
    }
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, googleUser.id] } },
    });
    await prisma.$disconnect();
  }

  const passed = results.filter((result) => result.ok).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  if (passed !== results.length) process.exitCode = 1;
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
