# Graphic Market API — QA & Optimization Report

**Date:** 2026-11-28  
**Scope:** Backend API (`backend/`) — auth, users, products, downloads, admin analytics, storage, subscriptions  
**Stack:** Node.js 24 / Express 4 / Prisma 6 / PostgreSQL (Neon) / Zata S3-compatible storage  
**Frontend:** `frontend/` is empty (0 files), so only the API was tested.

---

## 1. Executive summary

I ran **135 live API checks** against the running server on `http://localhost:5000`.  
Result: **130 passed, 5 failed**. After triage, 4 failed assertions point to real defects and 1 was a test-expectation artifact (CORS is enforced by the browser, not the server). The suite also **confirmed several serious issues with tests that intentionally assert current behavior** (missing rate limiting, user-deletion FK failure, deleted-user token acceptance, error-detail leakage).

The API is functional and the core authorization model is sound: users cannot access admin routes, cannot self-promote, cannot update/delete other users, and cannot create/update/delete products. Validation, mass-assignment protection, SQL-injection safety, product visibility, download gating, analytics, and OAuth state checks all work.

The most important problems are:

| # | Severity | Finding |
|---|----------|---------|
| 1 | **Critical** | Real Neon credentials are committed in `.env.example`, and JWT secrets are very weak (21 and 10 chars). |
| 2 | **Critical** | No rate limiting or lockout on login/register. 12 failed logins produced no `429`. |
| 3 | **Critical** | Refresh tokens are stateless and not revocable. A pre-logout refresh token still works; a rotated token can be replayed. |
| 4 | **Critical** | Deleting a user who owns products returns `500` (FK `RESTRICT`) and leaks the Prisma error. |
| 5 | **Critical** | A deleted user's access token still works for up to 15 minutes; product detail then returns `500`. |
| 6 | **Critical** | No subscription/payment endpoints exist, even though subscriptions are a core feature. |
| 7 | **High** | No password change, password reset, or email verification. |
| 8 | **High** | Error responses leak internal parser/Prisma details. |
| 9 | **High** | View/download analytics can be inflated, are stale in responses, and count admin downloads. |
| 10 | **High** | Product lists generate one presigned preview URL per item, with no CDN/cache strategy. |

**Bottom line:** fix the auth/session and user-deletion issues before adding features. Then add the subscription API, harden uploads, and optimize search/list performance.

---

## 2. Test environment and method

- Server was already running (`node src/server.js`, port `5000`).
- Health endpoint responded `200`; Neon DB and Prisma were reachable.
- Temporary QA users/products/subscriptions were created through the API and directly through Prisma where no API exists.
- All QA data was removed at the end. The DB was restored to its original state: **3 users, 0 products, 0 subscriptions**.
- Google OAuth was tested only up to the redirect/state check; no real Google token exchange was performed.
- S3 presigned URL generation was tested. The multipart route (`POST /products/with-files`) was tested with real files streamed to Zata, and the uploaded objects were removed afterward.
- The multipart route was validated with **17 additional live checks**: create `201`, RBAC `403`, unsupported MIME `400`, missing preview `400`, invalid `isPublished` `400`, temp-file cleanup, and delete cleanup.

---

## 3. Test results

### 3.1 Passed areas

| Area | What was verified |
|------|-------------------|
| Health | `GET /api/health` returns `200` and `{ status: "ok" }`. |
| Registration | Required fields, email format, password rules, duplicate email `409`, role-injection ignored. |
| Login | Wrong password `401`, case-insensitive email, access token + HttpOnly refresh cookie. |
| Session | `/auth/me` with/without/invalid token, refresh with/without/invalid cookie, logout. |
| Google OAuth | Redirect to Google, `state` cookie/URL match, bad state redirect, provider error redirect. |
| RBAC | User blocked from `/users`, `/admin/*`, upload URL, product create/update/delete; admin allowed. |
| User self-service | Own profile read/update; cannot self-promote; duplicate email `409`; non-numeric id `400`. |
| Upload validation | Missing size, disallowed MIME, >500 MB design, >10 MB preview, valid keys. |
| Product CRUD | Create/read/update/delete; unpublished hidden from users; admin draft filter. |
| Product validation | Bad key prefix, negative price, unknown creator, page/limit/category/sort validation. |
| Downloads | No subscription `403`; active subscription `200`; expired/PAST_DUE `403`; admin bypass. |
| Analytics | Product analytics, per-product trend, unique viewers, admin user detail. |
| Security headers | Helmet headers present; `x-powered-by` hidden. |
| CORS | Configured origin receives `Access-Control-Allow-Origin`; browser blocks other origins. |
| Input safety | SQL-injection-style search safe; unknown fields stripped; malformed JSON `400`. |

### 3.2 Confirmed defects

#### C1 — Real credentials in `.env.example` + weak JWT secrets (Critical)

**Evidence**

- `backend/.env.example` contains live-looking Neon connection strings with the database password, not placeholders.
- `backend/.env` has `JWT_ACCESS_SECRET` of **21 characters** and `JWT_REFRESH_SECRET` of **10 characters**.
- `.env` is ignored by `backend/.gitignore`, but `.env.example` is not, and there is no root `.gitignore`.

**Impact**

- Anyone with the repository/archive can connect to the database.
- Weak JWT secrets can be brute-forced/guessed; an attacker could forge admin access tokens.

**Fix**

1. Rotate the Neon database password immediately (Neon dashboard → reset password).
2. Replace `.env.example` with placeholders only:
   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@HOST/DB?sslmode=require"
   DIRECT_URL="postgresql://USER:PASSWORD@HOST/DB?sslmode=require"
   JWT_ACCESS_SECRET="<64-byte-random-hex>"
   JWT_REFRESH_SECRET="<64-byte-random-hex>"
   ```
3. Generate secrets:
   ```bash
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```
4. Add a root `.gitignore` covering `.env`, `.env.*`, `node_modules`, `dist`, logs.
5. If the repo was ever pushed/shared, treat the old secrets as compromised and rotate all of them (DB, JWT, Zata keys, Google secret).

#### C2 — No rate limiting or account lockout (Critical)

**Evidence**

- 12 consecutive wrong-password logins returned `401` every time; no `429`.
- No `express-rate-limit` dependency and no limiter middleware.

**Impact**

- Credential stuffing, brute force, registration spam, download/analytics abuse.

**Fix**

```bash
npm i express-rate-limit
```

```js
import rateLimit from "express-rate-limit";

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Try again later." },
});

router.post("/register", authLimiter, validate(registerSchema), register);
router.post("/login", authLimiter, validate(loginSchema), login);
```

Also add:
- per-email + per-IP counters (Redis in production),
- exponential backoff or temporary lock after repeated failures,
- CAPTCHA after N failures,
- a dummy bcrypt compare when the user does not exist, so login timing does not reveal whether an email is registered,
- a separate limiter for downloads/upload URLs/analytics,
- `app.set("trust proxy", 1)` if deployed behind a proxy.

#### C3 — Refresh tokens are not revocable; rotation is cosmetic (Critical)

**Evidence**

- After `POST /auth/refresh`, replaying the **old** refresh cookie still returned `200`.
- After `POST /auth/logout`, replaying the pre-logout refresh cookie still returned `200`.
- Calling refresh twice within the same second returned the **same** token (JWT `iat` has 1-second granularity, no `jti`).
- After 1.2 s, a new token was issued, but the old one still worked.

**Impact**

- A stolen refresh token is valid for 7 days even after logout or password change.
- No reuse detection: an attacker and the legitimate user can both keep refreshing.

**Fix**

Add a `RefreshSession` model and a unique `jti`:

```prisma
model RefreshSession {
  id         String   @id @default(uuid())
  userId     Int
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  jti        String   @unique
  tokenHash  String   @unique
  expiresAt  DateTime
  revokedAt  DateTime?
  replacedBy String?
  userAgent  String?
  ip         String?
  createdAt  DateTime @default(now())

  @@index([userId, expiresAt])
}
```

- Include `jti` in the refresh JWT.
- On refresh: verify signature, find session by `jti`, reject if revoked/expired, mark it revoked, create a new session, set the new cookie.
- On reuse of a revoked token: revoke the whole session family and force re-login.
- On logout: revoke the current session.
- On password change/reset: revoke all user sessions.
- Add `tokenVersion` to `User` and include it in access tokens; increment it to invalidate all access tokens.
- Pin the JWT algorithm and claims in `jwt.verify`: `algorithms: ["HS256"]`, `issuer`, and `audience`. Add a `jti` to every refresh token.

#### C4 — Deleting a user who owns products returns `500` (Critical)

**Evidence**

- `DELETE /api/users/:id` for a user who created a product returned `500`.
- Response message exposed the Prisma foreign-key constraint detail.
- The FK is `Product.creatorId → User.id ON DELETE RESTRICT`.

**Impact**

- Admin cannot delete a user who has ever created a product.
- The API leaks database internals.

**Fix (choose a product policy)**

- **Block with a clear `409`:** count products first and return “User owns N products; reassign or delete them first.”
- **Reassign:** move products to another admin/system user before deleting.
- **Soft delete:** add `deletedAt` to `User`, keep the row, filter it out of auth/lists. Best for marketplace audit/history.

Also add a `P2003` branch in the error handler and never expose `err.meta`.

#### C5 — Deleted user's access token remains valid; product detail then `500` (Critical)

**Evidence**

After deleting the user:

| Request with the deleted user's old access token | Result |
|---|---|
| `GET /auth/me` | `404` (DB check) |
| `GET /products` | `200` (token accepted, no DB check) |
| `GET /products/:id` | `500` (view event insert violates `ProductEvent.userId` FK) |
| `GET /products/:id/download` | `403` (subscription cascade-deleted) |
| `POST /auth/refresh` with old refresh cookie | `401` (user no longer exists) |

**Impact**

- Deleted/banned users retain read access for the access-token lifetime (default 15 min).
- Their actions can produce `500`s and corrupt analytics.

**Fix**

- In `authenticate`, load the user (or a cached user record) and reject if missing/disabled:
  ```js
  const user = await prisma.user.findUnique({
    where: { id: Number(payload.sub) },
    select: { id: true, role: true, tokenVersion: true, deletedAt: true },
  });
  if (!user || user.deletedAt) return res.status(401).json({ success: false, message: "Session is no longer valid" });
  if (payload.ver !== user.tokenVersion) return res.status(401).json({ success: false, message: "Session expired" });
  req.user = user;
  ```
- Cache the lookup (Redis/`Map` with short TTL) if the DB hit is too expensive.
- Alternatively keep access tokens short (5–10 min) and use a revocation list, but still handle missing users in event writes.
- In `getProductById`, only create the `VIEW` event if the user still exists, or use a nullable/soft-deleted user relation.

#### C6 — No subscription/payment API (Critical feature gap)

**Evidence**

- `GET /api/subscriptions` → `404`
- `POST /api/subscriptions` → `404`
- `POST /api/webhooks/stripe` → `404`
- `Subscription` is only a DB model; there is no controller/route.

**Impact**

- Users cannot actually subscribe, cancel, resume, or see their plan.
- Downloads can only be enabled by manually inserting rows.
- No payment provider integration, invoices, or lifecycle handling.

**Fix**

Add:
- `GET /plans`
- `POST /subscriptions/checkout` (Stripe Checkout session)
- `GET /subscriptions/me`
- `POST /subscriptions/portal`
- `POST /subscriptions/cancel` / `resume`
- `POST /webhooks/stripe` (raw body + signature verification + idempotency)

Extend the model with `stripeCustomerId`, `stripeSubscriptionId`, `priceId`, `currentPeriodStart`, `cancelAtPeriodEnd`, `canceledAt`, and statuses like `TRIALING`, `INCOMPLETE`, `UNPAID`.

Also decide what `Product.price` means. There is no `Order`/`Purchase` model, so either remove the price or add one-time purchases alongside subscriptions.

#### C7 — No password change/reset/email verification (High)

**Evidence**

- `PUT /api/auth/password` → `404`
- `POST /api/auth/forgot-password` → `404`
- `User` has no `emailVerified` field.

**Impact**

- Users cannot rotate a compromised password.
- No account recovery.
- Email ownership is never proven; combined with OAuth email linking, this is an account-linking risk.

**Fix**

- `PUT /auth/password` (verify current password, revoke sessions).
- `POST /auth/forgot-password` + `POST /auth/reset-password` (single-use, hashed, short-lived token).
- `emailVerified` + verification token; block downloads/admin actions until verified if needed.
- Require explicit confirmation before linking a Google identity to an existing password account.

#### C8 — Error handler leaks internal details (High)

**Evidence**

- Malformed JSON returned the parser message.
- User deletion returned the Prisma FK constraint message.
- `errorHandler` sends `err.message` for all errors, including `500`.

**Fix**

```js
export const errorHandler = (err, req, res, next) => {
  const requestId = req.id;
  console.error({ requestId, err });

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "Invalid JSON body", requestId });
  }
  if (err.code === "P2002") {
    return res.status(409).json({ success: false, message: "A record with that value already exists", requestId });
  }
  if (err.code === "P2003") {
    return res.status(409).json({ success: false, message: "Operation blocked by related records", requestId });
  }
  if (err.code === "P2025") {
    return res.status(404).json({ success: false, message: "Record not found", requestId });
  }

  const status = err.status || 500;
  res.status(status).json({
    success: false,
    message: status >= 500 ? "Internal Server Error" : err.message,
    requestId,
  });
};
```

#### C9 — No admin audit log / soft delete / last-admin protection (High)

**Code review**

- Admin create/update/delete product and delete user actions are not recorded.
- Admin can delete their own account or the last admin.
- Deletions are hard deletes.

**Fix**

- `AdminAuditLog { id, actorId, action, entity, entityId, before, after, ip, createdAt }`.
- Soft delete for users/products (`deletedAt`).
- Block deleting the last `ADMIN` or self-deletion unless another admin exists.
- Add an admin action history endpoint.

### 3.3 High-priority performance/correctness issues

#### H1 — View/download analytics are inflated, stale, and include admin activity

**Evidence**

- First `GET /products/:id` returned `viewCount: 0` even though the DB was incremented to `1`. The response is serialized from the pre-increment object.
- Second `GET` returned `viewCount: 1` (DB `2`).
- `GET /products/:id/download` as **admin** incremented `downloadCount`; the count was `3` after one admin + two user downloads.
- No per-user/day dedupe; refreshing a product page inflates views.
- Download count increments when a URL is issued, not when the file is actually downloaded.

**Fix**

- Return the updated counters (increment result) or omit them from detail responses.
- Deduplicate views: add `eventDay` and a unique key `(productId, userId, type, eventDay)`, or a Redis set with TTL.
- Exclude admin events or store `isAdmin`/`actorRole` on events.
- Count downloads once per user/product/day, or record actual S3 GETs via logs/queue.
- Reconcile denormalized counters from events periodically.

#### H2 — N+1 presigned preview URLs on every product list

**Evidence**

- `serializeProduct()` calls `getViewUrl(previewImageKey)` for every item.
- A 12-item page performs 12 signing operations; a 50-item page performs 50.
- Preview URLs expire in 1 hour, so cached pages break later.

**Impact**

- Extra CPU/latency per list request; signed URLs are not CDN-cacheable.
- Larger pages scale linearly.

**Fix**

- Put previews in a public-read bucket or serve via CDN with stable URLs.
- If previews must stay private, cache signed URLs by key for ~50 minutes (Redis/in-memory).
- Sign once per unique key per request; batch where possible.
- Consider a stable image proxy endpoint with its own cache headers.
- Keep design files private; never put them in the public preview bucket.

#### H3 — Search is a full scan; indexes are incomplete

**Evidence**

- `name: { contains: search }` and `description: { contains: search }` compile to `ILIKE '%term%'`.
- Existing indexes are single-column (`category`, `isPublished`, `creatorId`, `downloadCount`).
- No `pg_trgm`/full-text index.

**Fix**

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "Product_name_trgm_idx" ON "Product" USING GIN ("name" gin_trgm_ops);
CREATE INDEX "Product_description_trgm_idx" ON "Product" USING GIN ("description" gin_trgm_ops);
CREATE INDEX "Product_published_category_created_idx"
  ON "Product" ("isPublished", "category", "createdAt" DESC);
CREATE INDEX "Product_published_download_idx"
  ON "Product" ("isPublished", "downloadCount" DESC);
CREATE INDEX "ProductEvent_user_type_created_idx"
  ON "ProductEvent" ("userId", "type", "createdAt" DESC);
```

- Add a stable sort tiebreaker: `orderBy: [SORT_OPTIONS[sort], { id: "desc" }]`.
- For very large catalogs, use PostgreSQL full-text search (`tsvector`) or a search service.

#### H4 — Admin user list is unpaginated and duplicated

**Evidence**

- `GET /api/users` returns every user with no `page`/`limit`/`meta`.
- `GET /api/admin/users` is paginated and does the same job.

**Fix**

- Deprecate/remove `GET /users` or add pagination.
- Keep one canonical admin list endpoint.
- Add sorting/filtering by role/status/createdAt.

#### H5 — Subscription model is incomplete and allows duplicates

**Evidence**

- Two `ACTIVE` subscriptions can exist for the same user (confirmed).
- `getUserDetail` takes the **latest** subscription by `createdAt`, not the currently active one.
- `hasActiveSubscription` only accepts `status: "ACTIVE"`; a `CANCELED` subscription with a future `currentPeriodEnd` is denied, which is usually wrong.
- No plan, provider IDs, period start, cancel-at-period-end, or grace period.

**Fix**

- Add plan/price/provider fields.
- Add a partial unique index for one active subscription per user:
  ```sql
  CREATE UNIQUE INDEX "Subscription_one_active_per_user"
  ON "Subscription" ("userId")
  WHERE status IN ('ACTIVE', 'PAST_DUE', 'TRIALING');
  ```
- Query the subscription covering `now()` rather than “latest”.
- Define a status machine and grace period.
- Add a scheduled job to expire ended subscriptions.

#### H6 — Upload validation is client-trusted; no malware scanning

**Evidence**

- `uploadUrlSchema` validates `size`, but `createUploadUrl` ignores it.
- The presigned `PutObjectCommand` has no `ContentLength` condition.
- No post-upload `HEAD`, checksum, magic-byte check, or virus scan.
- Design files and previews share the same bucket.

**Fix**

- Pass `ContentLength: size` to the presigned PUT (or use a `ContentLengthRange` policy).
- After upload, `HeadObject` and verify size/type/checksum.
- Validate magic bytes (not just the declared MIME).
- Scan files (ClamAV or a cloud scanner) before publishing.
- The multipart route enforces the declared MIME and the 500 MB / 10 MB limits, but it still trusts the client's `Content-Type`; add magic-byte checks there too.
- Use separate buckets/prefixes with private design files and public/CDN previews.
- Configure the Zata bucket CORS policy to allow `PUT` from `CLIENT_URL`; otherwise browser uploads fail even though Postman works.
- Consider `Content-Disposition: attachment` and per-download signed URLs only.

#### H7 — CORS, proxy, compression, logging, health

- CORS is configured with a single string origin. The `cors` package always returns that origin in `Access-Control-Allow-Origin`; browsers block other origins, but the server does not reject them. If you need server-side rejection, use an origin callback.
- In production the refresh cookie uses `SameSite=None`, so add an Origin/Referer check or a CSRF token to `POST /auth/refresh` and `POST /auth/logout`.
- Add `app.set("trust proxy", 1)` behind Render/Railway/Nginx so rate limiting and `req.ip` work.
- Add `compression` for JSON responses (small win).
- Add request IDs (`crypto.randomUUID()`) and structured logs (pino).
- `/health` only checks process uptime; add a DB ping and a separate `/ready`.
- Add `server.close` timeout and `unhandledRejection`/`uncaughtException` handlers.

### 3.4 Medium/low-priority findings

| # | Finding | Suggested fix |
|---|---------|---------------|
| M1 | `PUT /products/:id` accepts `{}` (no-op) | Reject empty updates with `400`. |
| M2 | Admin cannot download an unpublished product (`404`) | Allow admins to download drafts for QA, or document the restriction. |
| M3 | Every product route requires auth | If the marketplace should be browsable anonymously, make `GET /products` and `GET /products/:id` public and make auth optional. |
| M4 | No API versioning or OpenAPI docs | Mount `/api/v1`, add OpenAPI/Swagger. |
| M5 | No tests, CI, lint, Docker, README | Add Vitest/Supertest, ESLint/Prettier, GitHub Actions, Docker Compose. |
| M6 | No soft delete/audit/favorites/reviews/licenses/tags | Add as product features; start with audit + soft delete. |
| M7 | Register reveals whether an email exists (`409`) | Return a generic response and send a verification email; or accept the tradeoff. |
| M8 | OAuth links by email without explicit confirmation | Require the user to confirm linking; add `emailVerified`. |
| M9 | No 2FA for admin; no session list/revoke-all | Add TOTP and a sessions endpoint. |
| M10 | `ProductCategory` is duplicated in Prisma and Zod | Derive from one source or generate the Zod enum. |
| M11 | No DB check constraints for `price >= 0`, currency length | Add `CHECK` constraints in a migration. |
| M12 | `designFileName` can contain control characters | Sanitize/strip CR/LF and quotes before using it in `Content-Disposition`. |
| M13 | `notFound` reflects `req.originalUrl` | Fine for JSON, but avoid rendering it as HTML in the frontend. |
| M14 | `zod` `required_error` is deprecated in Zod 4 | Migrate to the new `error` API. |
| M15 | `morgan` only in development | Use structured logs in production; redact sensitive headers. |
| M16 | `getProductTrend` uses Prisma `distinct` (in-memory) | Use `groupBy` or raw `COUNT(DISTINCT "userId")`. |
| M17 | Analytics mixes lifetime and range metrics | Label each metric or make all range-based. |
| M18 | `date_trunc` uses DB timezone (UTC) | Pass the business timezone explicitly. |
| M19 | No subscription expiration job | Add a scheduled job/cron. |
| M20 | No payment webhook idempotency | Add a `WebhookEvent` table keyed by provider event ID. |
| M21 | No download history endpoint for users | Add `GET /users/me/downloads`. |
| M22 | No admin role-management endpoint | Add `PATCH /admin/users/:id/role` with last-admin protection. |
| M23 | No account deletion/GDPR export | Add self-service deletion/anonymization and data export. |
| M24 | `express.urlencoded` is unnecessary for a JSON API | Remove it unless forms are used. |
| M25 | `errorHandler` has an unused `next` parameter | Remove or use it for delegated errors. |
| M26 | Free products (`price: 0`) still require an active subscription to download | Decide whether price-0 products bypass the paywall. |
| M27 | `Product.price` exists but there is no `Order`/`Purchase` model | Remove price or add one-time purchases alongside subscriptions. |
| M28 | Login timing can reveal whether an email exists (no bcrypt compare for unknown users) | Compare against a dummy bcrypt hash before returning `401`. |
| M29 | Refresh/logout are CSRF-able in production with `SameSite=None` | Add an Origin check or CSRF token. |
| M30 | Browser uploads need a Zata bucket CORS rule for `PUT` from `CLIENT_URL` | Configure bucket CORS; Postman bypasses CORS. |
| M31 | `jwt.verify` does not pin algorithm/issuer/audience | Add `algorithms: ["HS256"]`, `issuer`, `audience`. |
| M32 | bcrypt truncates passwords at 72 **bytes**; the validator limits 72 **characters** | Pre-hash with SHA-256 or enforce a byte limit. |
| M33 | `errorHandler` does not check `res.headersSent` and logs full errors | Add the guard and redact sensitive fields. |
| M34 | Missing indexes for common queries | Add `Subscription(userId,status,currentPeriodEnd)`, `User(createdAt)`, `User(role)`, `Product(isPublished,createdAt)`, `Product(isPublished,price)`, `Product(isPublished,viewCount)`. |
| M35 | Analytics trend has no zero-filled days | Fill missing days in the API or frontend for stable charts. |
| M36 | Product lists have no `Cache-Control`/ETag | Add short-lived cache headers or CDN caching for public lists. |
| M37 | CORS responses do not set `Vary: Origin` | Add it if the allowed origin becomes dynamic. |

---

## 4. Recommended priority plan

### P0 — Do before sharing/deploying (today)

1. Rotate Neon password, Zata keys, Google secret, and both JWT secrets.
2. Replace `.env.example` with placeholders; add root `.gitignore`; scan git history for secrets.
3. Add auth rate limiting + lockout/backoff.
4. Fix user deletion policy (block `409` or soft delete) and add `P2003` handling.
5. Stop leaking internal error messages.
6. Add a user-existence/status check to `authenticate` (or short access tokens + revocation).
7. Implement the subscription API or hide the feature until it exists.

### P1 — This week

8. Refresh-session table + `jti` + rotation/reuse detection + logout/password revocation.
9. Password change/reset + email verification.
10. View/download dedupe; exclude admin events; return updated counters.
11. Public/CDN preview URLs or cached signed URLs.
12. Add `pg_trgm` + composite indexes + stable sort tiebreaker.
13. Paginate `GET /users`; consolidate admin endpoints.
14. Enforce upload size/type server-side; add virus scanning.
15. Add subscription data-model constraints and lifecycle job.

### P2 — Next

16. Vitest/Supertest integration tests + CI.
17. OpenAPI/Swagger docs.
18. Admin audit log + soft delete + last-admin protection.
19. 2FA, session management, account deletion/GDPR.
20. Structured logging, request IDs, Sentry, DB health/readiness, metrics.
21. Docker Compose, README, deployment checklist.
22. Load test product list/search/download with k6.

---

## 5. Test matrix (summary)

| Group | Checks | Pass | Fail | Notes |
|---|---:|---:|---:|---|
| Health | 2 | 2 | 0 | — |
| Registration/validation | 10 | 10 | 0 | Role injection blocked. |
| Login/session | 15 | 14 | 1 | Refresh rotation/replay issue. |
| Google OAuth | 4 | 4 | 0 | Redirect/state only. |
| Authorization/RBAC | 15 | 15 | 0 | User/admin boundaries hold. |
| User self-service | 9 | 9 | 0 | No password change endpoint. |
| Upload URL validation | 8 | 8 | 0 | — |
| Product CRUD/visibility | 48 | 45 | 3 | View count lag; admin download counted; admin draft download blocked. |
| Subscriptions API | 3 | 3 | 0 | All 404 — feature gap. |
| User deletion/data integrity | 11 | 11 | 0 | Confirmed `500` and stale-token behavior. |
| Rate limiting | 1 | 1 | 0 | Test confirms **no `429`** after 12 failures. |
| HTTP/CORS/errors | 9 | 8 | 1 | CORS is browser-enforced; malformed JSON leaks detail. |
| **Total** | **135** | **130** | **5** | 4 real failed assertions + 1 test artifact. |

> Note: “Pass” in the deletion/data-integrity and rate-limiting rows means the test **confirmed the current behavior**, not that the behavior is desirable. See C2/C4/C5.

---

## 6. What was not tested

- The React frontend (the `frontend/` folder is empty).
- Real Google OAuth token exchange/userinfo (requires a browser and Google consent).
- Real Zata download with actual files (uploads via the multipart route were tested; the signed download URL was generated but not fetched).
- Payment flows (no endpoints exist).
- Load/performance with a large catalog (no dataset; findings are from code inspection).
- Production deployment/proxy/cookie behavior.

---

## 7. How to reproduce the tests

The Postman collection and guide are in:

- `postman/Graphic-Market.postman_collection.json`
- `postman/Graphic-Market.postman_environment.json`
- `POSTMAN_GUIDE.md`

Quick start:

1. Start the backend: `cd backend && npm run dev`
2. Import the collection and environment into Postman.
3. Set `adminEmail`/`adminPassword` (create/promote an admin first).
4. Run folders `00` → `08` in order.
5. For download tests, grant a subscription (see guide).
6. For file tests, upload real files to the presigned URLs.

---

## 8. Final note

The codebase is clean and readable, with good separation of routes/controllers/validators/services. The main risks are not architectural — they are operational/security gaps (secrets, rate limiting, session revocation, deletion semantics) and the missing subscription feature. Fixing the P0 items will remove the highest-risk issues; the P1 items will make the app production-ready.
