import axios from "axios";
import { getAccessToken, setAccessToken, clearAccessToken } from "./tokenStore";

const baseURL = import.meta.env.VITE_API_URL;

// Vite inlines env vars at build time. A missing value means every request goes
// to the frontend domain instead of the API, so make it loud in the console.
if (!baseURL) {
  console.error(
    "[api] VITE_API_URL is not set. Add it in Vercel (Settings → Environment Variables) and redeploy.",
  );
}

// Main client for all app requests. withCredentials sends the refresh cookie.
export const api = axios.create({
  baseURL,
  withCredentials: true,
  // Render's free instances sleep when idle and can take ~50s to wake. A
  // shorter timeout would make the first page load fail while the API boots.
  timeout: 60000,
});

// Separate client for refresh, so a failed refresh doesn't trigger the interceptors again
const refreshClient = axios.create({ baseURL, withCredentials: true });

// Attach the access token to every request
api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// One refresh at a time. If several requests get 401 together, they share this promise.
let refreshPromise = null;

const refreshAccessToken = () => {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post("/auth/refresh")
      .then((res) => {
        const token = res.data.data.accessToken;
        setAccessToken(token);
        return token;
      })
      .catch((err) => {
        clearAccessToken();
        throw err;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

// Turn Axios errors into one simple shape the UI can use
const normalizeError = (error) => ({
  status: error.response?.status ?? 0,
  message:
    error.response?.data?.message ?? error.message ?? "Something went wrong",
  errors: error.response?.data?.errors ?? [],
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    // These endpoints must never trigger another refresh attempt.
    const noRefreshRoutes = [
      "/auth/login",
      "/auth/register",
      "/auth/google",
      "/auth/refresh",
      "/auth/logout",
      "/auth/verify-email",
      "/auth/resend-verification",
      "/auth/forgot-password",
      "/auth/reset-password",
    ];
    const isAuthRoute = noRefreshRoutes.some((route) =>
      original?.url?.includes(route),
    );

    // On 401, refresh once and retry the original request
    if (status === 401 && original && !original._retry && !isAuthRoute) {
      original._retry = true;
      try {
        const token = await refreshAccessToken();
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      } catch {
        // Refresh failed: the session is gone. The AuthContext listens for this event.
        window.dispatchEvent(new Event("auth:logout"));
        return Promise.reject(normalizeError(error));
      }
    }

    return Promise.reject(normalizeError(error));
  },
);
