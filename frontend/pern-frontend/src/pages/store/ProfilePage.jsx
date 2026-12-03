import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Camera,
  Mail,
  User,
  Lock,
  ShieldCheck,
  Crown,
  Download,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  ArrowRight,
  CalendarDays,
} from "lucide-react";
import { userApi } from "../../api/user.api";
import { useAuth } from "../../context/AuthContext";
import { notify } from "../../lib/notify";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Card from "../../components/ui/Card";
import Badge from "../../components/ui/Badge";
import Modal from "../../components/ui/Modal";
import Avatar from "../../components/ui/Avatar";
import { Skeleton } from "../../components/ui/Skeleton";
import FileDropzone from "../../components/upload/FileDropzone";

const PLAN_NAMES = { starter: "Starter", pro: "Pro", premium: "Premium" };
const IMAGE_ACCEPT = { "image/png": [], "image/jpeg": [], "image/webp": [] };

const fmtDate = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

const daysLeft = (iso) => {
  if (!iso) return 0;
  return Math.max(
    0,
    Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000),
  );
};

function AvatarModal({ open, onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);

  // Release the object URL when the modal closes or the file changes
  useEffect(() => {
    if (!preview.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const reset = () => {
    setFile(null);
    setPreview("");
    setProgress(0);
  };

  const close = () => {
    if (uploading) return;
    reset();
    onClose();
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    try {
      const { avatar } = await userApi.uploadAvatar(file, setProgress);
      notify.success("Profile photo updated");
      onDone(avatar);
      reset();
      onClose();
    } catch (err) {
      notify.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Change profile photo"
      description="A square image works best."
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={uploading}>
            Cancel
          </Button>
          <Button onClick={handleUpload} disabled={!file} loading={uploading}>
            {uploading ? `Uploading ${progress}%` : "Save photo"}
          </Button>
        </>
      }
    >
      <FileDropzone
        accept={IMAGE_ACCEPT}
        label="New photo"
        preview={preview}
        uploading={uploading}
        progress={progress}
        maxMb={5}
        onFile={(f) => {
          setFile(f);
          setPreview(URL.createObjectURL(f));
        }}
        onRemove={() => {
          setFile(null);
          setPreview("");
        }}
      />
    </Modal>
  );
}

function PersonalInfo({ profile, onSaved }) {
  const [name, setName] = useState(profile.name ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const dirty = name.trim() !== (profile.name ?? "");

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const updated = await userApi.update({ name: name.trim() });
      onSaved(updated);
      notify.success("Profile saved");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <div className="mb-5">
        <h2 className="text-base font-semibold text-ink-900">
          Personal information
        </h2>
        <p className="mt-0.5 text-sm text-ink-500">
          This is how you appear across Design Store.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <Input
          label="Full name"
          icon={User}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          required
          error={error}
        />
        <Input
          label="Email"
          icon={Mail}
          value={profile.email}
          disabled
          hint={profile.emailVerified ? "Verified" : "Not verified yet"}
          className="bg-ink-50 text-ink-500"
        />
        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={!dirty || name.trim().length < 2}
            loading={saving}
          >
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PasswordCard({ profile, onToken }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const hasPassword = profile.hasPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (next !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setSaving(true);
    try {
      const { accessToken } = await userApi.changePassword({
        ...(hasPassword && { currentPassword: current }),
        newPassword: next,
      });
      onToken(accessToken);
      setCurrent("");
      setNext("");
      setConfirm("");
      notify.success("Password updated. Other devices were signed out.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const EyeButton = (
    <button
      type="button"
      onClick={() => setShow((s) => !s)}
      className="rounded-lg p-2 text-ink-400 hover:text-ink-700 active:bg-ink-100"
      aria-label={show ? "Hide passwords" : "Show passwords"}
    >
      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );

  return (
    <Card>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink-900">
            {hasPassword ? "Change password" : "Set a password"}
          </h2>
          <p className="mt-0.5 text-sm text-ink-500">
            {hasPassword
              ? "Use at least 8 characters. Changing it signs out your other devices."
              : "You signed in with Google. Add a password to log in with email too."}
          </p>
        </div>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <Lock className="h-4 w-4" />
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {hasPassword && (
          <Input
            label="Current password"
            type={show ? "text" : "password"}
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
            required
            right={EyeButton}
          />
        )}
        <Input
          label="New password"
          type={show ? "text" : "password"}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          autoComplete="new-password"
          minLength={8}
          hint="Minimum 8 characters"
          required
          right={hasPassword ? null : EyeButton}
        />
        <Input
          label="Confirm new password"
          type={show ? "text" : "password"}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
          required
          error={error}
        />

        <div className="flex justify-end">
          <Button
            type="submit"
            loading={saving}
            disabled={!next || !confirm || (hasPassword && !current)}
          >
            {hasPassword ? "Update password" : "Set password"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function SubscriptionCard({ sub }) {
  const [now] = useState(() => Date.now());
  const active =
    sub?.status === "ACTIVE" && new Date(sub.currentPeriodEnd).getTime() > now;

  return (
    <Card className="flex flex-col">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-ink-500">Subscription</p>
        <Badge tone={active ? "success" : sub ? "warn" : "neutral"}>
          {active ? "Active" : sub ? "Expired" : "Free"}
        </Badge>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent-50 text-accent-600">
          <Crown className="h-5 w-5" />
        </span>
        <div>
          <p className="text-lg font-semibold text-ink-900">
            {sub ? PLAN_NAMES[sub.planId] ?? sub.planId : "No plan yet"}
          </p>
          <p className="text-xs text-ink-500">
            {active
              ? `${daysLeft(sub.currentPeriodEnd)} days left, renews ${fmtDate(
                  sub.currentPeriodEnd,
                )}`
              : sub
                ? `Ended ${fmtDate(sub.currentPeriodEnd)}`
                : "Unlock unlimited downloads"}
          </p>
        </div>
      </div>

      <Link
        to="/pricing"
        className="mt-5 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-800"
      >
        {active ? "Manage plan" : "View plans"} <ArrowRight className="h-4 w-4" />
      </Link>
    </Card>
  );
}

function StatTile({ icon: Icon, label, value, tone = "brand" }) {
  const tones = {
    brand: "bg-brand-50 text-brand-600",
    accent: "bg-accent-50 text-accent-600",
  };
  return (
    <Card className="flex items-center gap-4">
      <span className={`grid h-11 w-11 place-items-center rounded-xl ${tones[tone]}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <p className="text-xs font-medium text-ink-500">
          {label}
        </p>
        <p className="text-2xl font-semibold tracking-tight text-ink-900">
          {value}
        </p>
      </div>
    </Card>
  );
}

function ProfileSkeleton() {
  return (
    <div className="container-page space-y-6 py-10 sm:py-12">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-40 w-full rounded-card" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Skeleton className="h-64 w-full rounded-card" />
          <Skeleton className="h-72 w-full rounded-card" />
        </div>
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const { updateUser, setAccessToken } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [avatarOpen, setAvatarOpen] = useState(false);

  useEffect(() => {
    let alive = true;

    userApi
      .me()
      .then((data) => {
        if (alive) setProfile(data);
      })
      .catch((err) => {
        if (alive) setError(err.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, []);

  const handleSaved = (updated) => {
    setProfile((current) => ({ ...current, ...updated }));
    updateUser({ name: updated.name });
  };

  const handleAvatar = (avatar) => {
    setProfile((current) => ({ ...current, avatar }));
    updateUser({ avatar });
  };

  if (loading) return <ProfileSkeleton />;

  if (error || !profile) {
    return (
      <div className="container-page py-12">
        <div className="flex items-start gap-2 rounded-card border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error || "Could not load your profile."}
        </div>
      </div>
    );
  }

  return (
    <div className="container-page space-y-8 py-10 sm:py-12">
      <PageHeader
        title="Your profile"
        subtitle="Manage your account, password and plan."
      />

      {/* Identity card */}
      <Card className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
        <div className="relative w-fit">
          <Avatar
            url={profile.avatar}
            name={profile.name}
            email={profile.email}
            className="h-20 w-20 text-2xl ring-4 ring-surface shadow-card"
            rounded="rounded-2xl"
          />
          <button
            type="button"
            onClick={() => setAvatarOpen(true)}
            aria-label="Change profile photo"
            className="absolute -bottom-2 -right-2 grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-surface shadow-sm ring-4 ring-surface transition-colors hover:bg-brand-700 active:bg-brand-800"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-xl font-semibold text-ink-900">
              {profile.name}
            </h2>
            <Badge tone={profile.role === "ADMIN" ? "brand" : "neutral"}>
              {profile.role === "ADMIN" ? "Admin" : "Member"}
            </Badge>
            {profile.emailVerified ? (
              <Badge tone="success">
                <ShieldCheck className="h-3 w-3" /> Verified
              </Badge>
            ) : (
              <Badge tone="warn">Unverified</Badge>
            )}
          </div>
          <p className="mt-1 truncate text-sm text-ink-500">{profile.email}</p>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-400">
            <CalendarDays className="h-3.5 w-3.5" /> Joined{" "}
            {fmtDate(profile.createdAt)}
          </p>
        </div>
      </Card>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2">
        <StatTile
          icon={Download}
          label="Downloads"
          value={profile.stats?.downloads ?? 0}
        />
        <StatTile
          icon={Sparkles}
          label="AI generations"
          value={profile.stats?.aiGenerations ?? 0}
          tone="accent"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <PersonalInfo profile={profile} onSaved={handleSaved} />
          <PasswordCard profile={profile} onToken={setAccessToken} />
        </div>

        <div className="space-y-6">
          <SubscriptionCard sub={profile.subscription} />
          <Card>
            <h2 className="text-base font-semibold text-ink-900">
              Sign-in methods
            </h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-ink-700">
                  <Mail className="h-4 w-4 text-ink-400" /> Email & password
                </span>
                {profile.hasPassword ? (
                  <CheckCircle2 className="h-4 w-4 text-success-600" />
                ) : (
                  <span className="text-xs text-ink-400">Not set</span>
                )}
              </li>
              <li className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-ink-700">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
                    <path
                      fill="#4285F4"
                      d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3a7.3 7.3 0 0 1-10.9-3.8H1.1v3.1A12 12 0 0 0 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.1 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.1a12 12 0 0 0 0 10.8l4-3.1z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5A11.8 11.8 0 0 0 1.1 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8z"
                    />
                  </svg>
                  Google
                </span>
                {profile.hasGoogle ? (
                  <CheckCircle2 className="h-4 w-4 text-success-600" />
                ) : (
                  <span className="text-xs text-ink-400">Not linked</span>
                )}
              </li>
            </ul>
          </Card>
        </div>
      </div>

      <AvatarModal
        open={avatarOpen}
        onClose={() => setAvatarOpen(false)}
        onDone={handleAvatar}
      />
    </div>
  );
}
