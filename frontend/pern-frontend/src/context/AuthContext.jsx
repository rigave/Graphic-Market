import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi } from "../api/auth.api";
import { setAccessToken as storeAccessToken } from "../api/tokenStore";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // true until we've checked for an existing session
  const [loading, setLoading] = useState(true);

  // Restore the session on page load using the refresh cookie
  useEffect(() => {
    authApi
      .refresh()
      .then((data) => setUser(data.user ?? null))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  // Axios dispatches this when the refresh fails mid-session
  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener("auth:logout", onLogout);
    return () => window.removeEventListener("auth:logout", onLogout);
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await authApi.login(email, password);
    // Unverified accounts get no session yet; the verify page finishes the login.
    if (data.requiresVerification) return data;
    setUser(data.user ?? null);
    return data;
  }, []);

  // Registration never logs in directly now; it always needs email verification.
  const register = useCallback((payload) => authApi.register(payload), []);

  // Called after the email code is verified. authApi stores the access token;
  // this keeps the user in context so the navbar updates immediately.
  const completeLogin = useCallback((data) => {
    setUser(data.user ?? null);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    authApi.logout();
    setUser(null);
  }, []);

  // Update the navbar immediately after a profile save without a re-login.
  const updateUser = useCallback((patch) => {
    setUser((current) => (current ? { ...current, ...patch } : current));
  }, []);

  const setAccessToken = useCallback((token) => {
    storeAccessToken(token);
  }, []);

  const value = {
    user,
    role: user?.role ?? null,
    isAuthenticated: !!user,
    isAdmin: user?.role === "ADMIN",
    loading,
    login,
    register,
    completeLogin,
    logout,
    updateUser,
    setAccessToken,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Use in components: const { user, login, logout } = useAuth();
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
