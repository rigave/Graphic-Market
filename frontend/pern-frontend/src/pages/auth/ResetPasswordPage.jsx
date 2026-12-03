import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Lock, KeyRound, Eye, EyeOff, AlertCircle } from "lucide-react";
import { authApi } from "../../api/auth.api";
import { notify } from "../../lib/notify";
import AuthShell from "../../components/AuthShell";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";

export default function ResetPasswordPage() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const email = state?.email;

  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  if (!email) return <Navigate to="/forgot-password" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password !== confirm) return setError("Passwords do not match.");
    setLoading(true);
    try {
      await authApi.resetPassword(email, code, password);
      notify.success("Password updated");
      navigate("/login", {
        replace: true,
        state: { message: "Password updated. Please log in." },
      });
    } catch (err) {
      setError(
        err.errors?.length
          ? err.errors.map((x) => x.message).join(". ")
          : err.message,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError("");
    setResending(true);
    try {
      await authApi.forgotPassword(email);
      notify.success("If the account exists, a new code has been sent");
    } catch (err) {
      notify.error(err.message);
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell
      title="Reset password"
      subtitle={`Enter the code we sent to ${email} and choose a new password.`}
      footer={
        <Link to="/login" className="font-medium text-ink-500 hover:text-ink-800">
          Back to login
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="6-digit code"
          icon={KeyRound}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          placeholder="123456"
          required
        />

        <Input
          label="New password"
          type={show ? "text" : "password"}
          icon={Lock}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Min 8 characters"
          autoComplete="new-password"
          minLength={8}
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

        <Input
          label="Confirm new password"
          type={show ? "text" : "password"}
          icon={Lock}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Repeat new password"
          autoComplete="new-password"
          required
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
          Update password
        </Button>
      </form>

      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={handleResend}
          disabled={resending}
          className="text-sm font-medium text-brand-700 hover:underline disabled:text-ink-400"
        >
          {resending ? "Sending..." : "Resend code"}
        </button>
      </div>
    </AuthShell>
  );
}