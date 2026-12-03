import { env } from "../config/env.js";

export const REFRESH_COOKIE = "refreshToken";
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

const cookieOptions = {
  httpOnly: true,
  secure: env.cookieSecure,
  // "none" is needed when the frontend is on a different domain in production (requires secure)
  sameSite: env.cookieSecure ? "none" : "lax",
  path: "/api/auth",
};

export const setRefreshCookie = (res, token) =>
  res.cookie(REFRESH_COOKIE, token, { ...cookieOptions, maxAge: SEVEN_DAYS });

export const clearRefreshCookie = (res) =>
  res.clearCookie(REFRESH_COOKIE, cookieOptions);
