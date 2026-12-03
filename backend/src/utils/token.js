import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const signAccessToken = (user) =>
  jwt.sign({ sub: String(user.id), role: user.role, tv: user.tokenVersion }, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessExpires,
  });

export const signRefreshToken = (user) =>
  jwt.sign(
    { sub: String(user.id), tv: user.tokenVersion },
    env.jwt.refreshSecret,
    { expiresIn: env.jwt.refreshExpires },
  );

export const verifyAccessToken = (token) =>
  jwt.verify(token, env.jwt.accessSecret);

export const verifyRefreshToken = (token) =>
  jwt.verify(token, env.jwt.refreshSecret);

// Clears the refresh cookie. Use the same options you set when you created it.
export const clearAuthCookies = (res) => {
  res.clearCookie("refreshToken", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
};