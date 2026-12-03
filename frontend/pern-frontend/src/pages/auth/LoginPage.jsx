import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, AlertCircle, CheckCircle2 } from "lucide-react";
import { authApi } from "../../api/auth.api";
import GoogleSignInButton from "../../components/GoogleSignInButton";
import AuthShell from "../../components/AuthShell";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import { useAuth } from "../../context/AuthContext";

export default function LoginPage() {
  const { login, completeLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from;
  const successMessage = location.state?.message;

  const [form, setForm] = useState({ email: "", password: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data = await login(form.email, form.password);
      if (data.requiresVerification) {
        navigate("/verify-email", { state: { email: data.email } });
        return;
      }
      const fallback = data.user?.role === "ADMIN" ? "/admin" : "/";
      navigate(from ?? fallback, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async (credential) => {
    setError("");
    setGoogleLoading(true);
    try {
      const data = await authApi.googleLogin(credential);
      completeLogin(data);
      const fallback = data.user?.role === "ADMIN" ? "/admin" : "/";
      navigate(from ?? fallback, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to access your downloads."
      footer={
        <>
          New here?{" "}
          <Link to="/register" className="font-medium text-brand-700 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {successMessage && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-success-200 bg-success-50 p-3 text-sm text-success-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Email"
          type="email"
          name="email"
          icon={Mail}
          value={form.email}
          onChange={handleChange}
          placeholder="you@example.com"
          autoComplete="email"
          required
        />

        <div>
          <Input
            label="Password"
            type={show ? "text" : "password"}
            name="password"
            icon={Lock}
            value={form.password}
            onChange={handleChange}
            placeholder="••••••••"
            autoComplete="current-password"
            required
            right={
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="rounded-lg p-2 text-ink-400 hover:text-ink-700 active:bg-ink-100"
                aria-label={show ? "Hide password" : "Show password"}
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />
          <div className="mt-2 text-right">
            <Link to="/forgot-password" className="text-sm font-medium text-brand-700 hover:underline">
              Forgot password?
            </Link>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Log in
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-ink-200" />
        <span className="text-xs font-medium text-ink-400">or</span>
        <span className="h-px flex-1 bg-ink-200" />
      </div>

      <div className="flex min-h-[44px] justify-center">
        <GoogleSignInButton onCredential={handleGoogle} />
      </div>
      {googleLoading && <p className="mt-2 text-center text-sm text-ink-500">Signing in…</p>}
    </AuthShell>
  );
}