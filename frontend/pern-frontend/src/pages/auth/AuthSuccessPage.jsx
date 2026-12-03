import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export default function AuthSuccessPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate("/login", { replace: true });
      return;
    }
    navigate(user.role === "ADMIN" ? "/admin" : "/", { replace: true });
  }, [loading, user, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-50 p-6">
      <div className="flex items-center gap-2.5 text-sm font-medium text-ink-600">
        <Loader2 className="h-4 w-4 text-brand-600 motion-safe:animate-spin" />
        Signing you in…
      </div>
    </div>
  );
}