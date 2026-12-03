import { api } from "./axios";
import { setAccessToken, clearAccessToken } from "./tokenStore";

// Only session-creating responses include an accessToken. Unverified logins and
// registrations return { requiresVerification, email } with no token.
const storeToken = (data) => {
  if (data?.accessToken) setAccessToken(data.accessToken);
  return data;
};

export const authApi = {
  login: async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    return storeToken(data.data);
  },

  register: async (payload) => {
    const { data } = await api.post("/auth/register", payload);
    return storeToken(data.data);
  },

  verifyEmail: async (email, code) => {
    const { data } = await api.post("/auth/verify-email", { email, code });
    return storeToken(data.data);
  },

  resendVerification: (email) =>
    api.post("/auth/resend-verification", { email }).then((r) => r.data),

  forgotPassword: (email) =>
    api.post("/auth/forgot-password", { email }).then((r) => r.data),

  resetPassword: (email, code, newPassword) =>
    api
      .post("/auth/reset-password", { email, code, newPassword })
      .then((r) => r.data),

  googleLogin: async (credential) => {
    const { data } = await api.post("/auth/google", { credential });
    return storeToken(data.data);
  },

  me: () => api.get("/auth/me").then((r) => r.data.data),

  // Used on app start, when only the HttpOnly refresh cookie survives a reload.
  refresh: async () => {
    const { data } = await api.post("/auth/refresh");
    setAccessToken(data.data.accessToken);
    return data.data;
  },

  // Clears the cookie on the server and the access token in memory.
  logout: async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      clearAccessToken();
    }
  },
};
