import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { authApi } from "../../api/auth.api";
import { useAuth } from "../../context/AuthContext";
import { notify } from "../../lib/notify";
import AuthShell from "../../components/AuthShell";
import Button from "../../components/ui/Button";

const COOLDOWN = 60;

export default function VerifyEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { completeLogin } = useAuth();

  const [email] = useState(
    () => location.state?.email ?? sessionStorage.getItem("pendingEmail"),
  );

  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(COOLDOWN);

  useEffect(() => {
    if (location.state?.email) {
      sessionStorage.setItem("pendingEmail", location.state.email);
    }
  }, [location.state]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  if (!email) return <Navigate to="/login" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await authApi.verifyEmail(email, code);
      sessionStorage.removeItem("pendingEmail");
      completeLogin(data);
      notify.success("Email verified");
      navigate(data.user.role === "ADMIN" ? "/admin" : "/", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError("");
    setResending(true);
    try {
      await authApi.resendVerification(email);
      notify.success("A new verification code has been sent");
      setCooldown(COOLDOWN);
    } catch (err) {
      notify.error(err.message);
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell
      title="Verify your email"
      subtitle={`We sent a 6-digit code to ${email}.`}
      footer={
        <Link to="/login" className="font-medium text-ink-500 hover:text-ink-800">
          Back to login
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          placeholder="– – – – – –"
          required
          className="h-16 w-full rounded-2xl border border-line-strong bg-surface text-center text-3xl font-semibold tracking-[0.4em] text-ink-900 placeholder:text-ink-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
        />

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={loading}
          disabled={code.length !== 6}
        >
          Verify
        </Button>
      </form>

      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={handleResend}
          disabled={cooldown > 0 || resending}
          className="text-sm font-medium text-brand-700 hover:underline disabled:text-ink-400 disabled:no-underline"
        >
          {cooldown > 0 ? `Resend code in ${cooldown}s` : resending ? "Sending..." : "Resend code"}
        </button>
      </div>
    </AuthShell>
  );
}