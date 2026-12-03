import { useEffect, useState } from "react";
import { Search, Users as UsersIcon, CheckCircle2, AlertCircle, Shield, Trash2 } from "lucide-react";
import { adminApi } from "../../api/admin.api";
import { formatDate } from "../../utils/format";
import { resolveAssetUrl } from "../../utils/assets";
import { notify } from "../../lib/notify";
import PageHeader from "../../components/ui/PageHeader";
import Input from "../../components/ui/Input";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import EmptyState from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";

const PLAN_NAMES = { starter: "Starter", pro: "Pro", premium: "Premium" };

const subLabel = (sub) => {
  if (!sub) return "None";
  const active = sub.status === "ACTIVE" && new Date(sub.currentPeriodEnd) > new Date();
  const plan = PLAN_NAMES[sub.planId] ?? sub.planId;
  return active ? plan : `${plan} (expired)`;
};

export default function AdminUsersPage() {
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const [roleTarget, setRoleTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = () => {
    setLoading(true);
    setError("");
    adminApi
      .listUsers({ page, search: query, role })
      .then(setResult)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [page, query, role]);

  const confirmRoleChange = async () => {
    if (!roleTarget) return;
    const next = roleTarget.role === "ADMIN" ? "USER" : "ADMIN";
    setBusyId(roleTarget.id);
    try {
      await adminApi.updateUserRole(roleTarget.id, next);
      notify.success(
        next === "ADMIN"
          ? `${roleTarget.email} is now an admin`
          : `Removed admin access from ${roleTarget.email}`
      );
      setRoleTarget(null);
      load();
    } catch (err) {
      notify.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await adminApi.deleteUser(deleteTarget.id);
      notify.success(`Deleted ${deleteTarget.email}`);
      setDeleteTarget(null);
      if (result.users.length === 1 && page > 1) setPage(page - 1);
      else load();
    } catch (err) {
      notify.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const users = result?.users ?? [];
  const nextRole = roleTarget?.role === "ADMIN" ? "USER" : "ADMIN";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        subtitle="Manage user roles, subscriptions, and accounts."
      />

      <div className="flex flex-wrap gap-3">
        <div className="w-full sm:w-72">
          <Input
            icon={Search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email"
          />
        </div>
        <select
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          className="h-11 rounded-xl border border-ink-200 bg-surface px-3.5 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
        >
          <option value="">All roles</option>
          <option value="USER">Users</option>
          <option value="ADMIN">Admins</option>
        </select>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!loading && users.length === 0 ? (
        <EmptyState
          icon={UsersIcon}
          title="No users found"
          description="Try adjusting your search or role filter."
        />
      ) : (
        <div className="card overflow-hidden p-0">
          <div className="divide-y divide-ink-100 md:hidden">
            {loading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="space-y-3 p-4">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-10 w-10 rounded-full" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-1/2" />
                        <Skeleton className="h-3 w-3/4" />
                      </div>
                    </div>
                    <Skeleton className="h-9 w-full" />
                  </div>
                ))
              : users.map((u) => (
                  <div key={u.id} className="space-y-3 p-4">
                    <div className="flex items-start gap-3">
                      {u.avatar ? (
                        <img
                          src={resolveAssetUrl(u.avatar)}
                          alt=""
                          className="h-10 w-10 shrink-0 rounded-full border border-ink-200 object-cover"
                        />
                      ) : (
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
                          {(u.name || u.email)[0].toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-ink-900">
                          {u.name || "—"}
                        </p>
                        <p className="flex min-w-0 items-center gap-1 text-xs text-ink-500">
                          <span className="truncate" title={u.email}>
                            {u.email}
                          </span>
                          {u.emailVerified ? (
                            <CheckCircle2
                              className="h-3.5 w-3.5 shrink-0 text-success-600"
                              title="Email verified"
                            />
                          ) : (
                            <AlertCircle
                              className="h-3.5 w-3.5 shrink-0 text-accent-600"
                              title="Email not verified"
                            />
                          )}
                        </p>
                      </div>
                      <Badge tone={u.role === "ADMIN" ? "brand" : "neutral"}>
                        {u.role}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-500">
                      <span>{subLabel(u.subscription)}</span>
                      <span>{u.downloadCount ?? 0} downloads</span>
                      <span>Joined {formatDate(u.createdAt)}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="flex-1"
                        onClick={() => setRoleTarget(u)}
                        disabled={busyId === u.id}
                      >
                        <Shield className="h-3.5 w-3.5" />
                        {u.role === "ADMIN" ? "Make user" : "Make admin"}
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(u)}
                        disabled={busyId === u.id}
                        aria-label={`Delete ${u.email}`}
                        title="Delete user"
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-ink-400 transition-colors hover:bg-danger-50 hover:text-danger-600 active:bg-danger-100 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="bg-ink-50/60 text-left text-xs font-medium text-ink-500">
                <tr>
                  <th className="px-3 py-3 font-medium sm:px-5">User</th>
                  <th className="hidden px-5 py-3 font-medium sm:table-cell">
                    Role
                  </th>
                  <th className="hidden px-5 py-3 font-medium xl:table-cell">
                    Subscription
                  </th>
                  <th className="hidden px-5 py-3 text-right font-medium md:table-cell">
                    Downloads
                  </th>
                  <th className="hidden px-5 py-3 font-medium xl:table-cell">
                    Joined
                  </th>
                  <th className="px-3 py-3 text-right font-medium sm:px-5">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {loading
                  ? Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i}>
                        <td className="px-5 py-3.5" colSpan={6}>
                          <Skeleton className="h-9 w-full" />
                        </td>
                      </tr>
                    ))
                  : users.map((u) => (
                      <tr key={u.id} className="transition-colors hover:bg-ink-50/60">
                        <td className="px-3 py-3.5 sm:px-5">
                          <div className="flex min-w-0 items-center gap-3">
                            {u.avatar ? (
                              <img
                                src={resolveAssetUrl(u.avatar)}
                                alt=""
                                className="h-9 w-9 shrink-0 rounded-full border border-ink-200 object-cover"
                              />
                            ) : (
                              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
                                {(u.name || u.email)[0].toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0 max-w-[11rem] sm:max-w-[15rem]">
                              <p className="truncate font-medium text-ink-900">{u.name || "—"}</p>
                              <p className="flex min-w-0 items-center gap-1 text-xs text-ink-500">
                                <span className="truncate" title={u.email}>
                                  {u.email}
                                </span>
                                {u.emailVerified ? (
                                  <CheckCircle2
                                    className="h-3.5 w-3.5 shrink-0 text-success-600"
                                    title="Email verified"
                                  />
                                ) : (
                                  <AlertCircle
                                    className="h-3.5 w-3.5 shrink-0 text-accent-600"
                                    title="Email not verified"
                                  />
                                )}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="hidden px-5 py-3.5 sm:table-cell">
                          <Badge tone={u.role === "ADMIN" ? "brand" : "neutral"}>{u.role}</Badge>
                        </td>
                        <td className="hidden whitespace-nowrap px-5 py-3.5 text-ink-600 xl:table-cell">
                          {subLabel(u.subscription)}
                        </td>
                        <td className="hidden px-5 py-3.5 text-right font-medium text-ink-700 md:table-cell">
                          {u.downloadCount ?? 0}
                        </td>
                        <td className="hidden whitespace-nowrap px-5 py-3.5 text-ink-500 xl:table-cell">
                          {formatDate(u.createdAt)}
                        </td>
                        <td className="px-3 py-3.5 sm:px-5">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setRoleTarget(u)}
                              disabled={busyId === u.id}
                              aria-label={`${u.role === "ADMIN" ? "Make user" : "Make admin"}: ${u.email}`}
                              title={u.role === "ADMIN" ? "Make user" : "Make admin"}
                            >
                              <Shield className="h-3.5 w-3.5" />
                              <span className="hidden min-[1440px]:inline">
                                {u.role === "ADMIN" ? "Make user" : "Make admin"}
                              </span>
                            </Button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              disabled={busyId === u.id}
                              aria-label={`Delete ${u.email}`}
                              title="Delete user"
                              className="rounded-xl p-2 text-ink-400 transition-colors hover:bg-danger-50 hover:text-danger-600 active:bg-danger-100 disabled:opacity-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {result && result.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <p className="text-ink-500">
            Page {result.page} of {result.totalPages}, {result.total} users
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => p - 1)}
              disabled={page <= 1}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => p + 1)}
              disabled={page >= result.totalPages}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <Modal
        open={!!roleTarget}
        onClose={() => !busyId && setRoleTarget(null)}
        title={nextRole === "ADMIN" ? "Grant admin access?" : "Remove admin access?"}
        description={
          roleTarget
            ? nextRole === "ADMIN"
              ? `${roleTarget.email} will be able to manage products and users.`
              : `${roleTarget.email} will be downgraded to a standard user.`
            : ""
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setRoleTarget(null)} disabled={!!busyId}>
              Cancel
            </Button>
            <Button onClick={confirmRoleChange} loading={busyId === roleTarget?.id}>
              Confirm
            </Button>
          </>
        }
      />

      <Modal
        open={!!deleteTarget}
        onClose={() => !busyId && setDeleteTarget(null)}
        title="Delete user?"
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.email}? This action cannot be undone.`
            : ""
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)} disabled={!!busyId}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={confirmDelete}
              loading={busyId === deleteTarget?.id}
            >
              Delete user
            </Button>
          </>
        }
      />
    </div>
  );
}
