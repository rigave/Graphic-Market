import { signAccessToken, signRefreshToken } from "../utils/token.js";
import { setRefreshCookie } from "../utils/cookies.js";

// Sets the refresh cookie and returns a new access token. Both tokens carry the
// user's current tokenVersion, so changing a password or role signs out old sessions.
export const issueAuthTokens = (res, user) => {
  setRefreshCookie(res, signRefreshToken(user));
  return signAccessToken(user);
};
