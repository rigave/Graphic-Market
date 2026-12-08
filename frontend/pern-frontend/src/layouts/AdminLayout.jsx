import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  Users,
  ArrowLeft,
  LogOut,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { notify } from "../lib/notify";
import { buttonClass } from "../components/ui/Button";
import Avatar from "../components/ui/Avatar";

const items = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/products", label: "Products", icon: Package },
  { to: "/admin/users", label: "Users", icon: Users },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    notify.success("Logged out");
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-canvas lg:flex">
      <aside className="flex flex-col border-b border-line bg-surface lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex h-16 items-center justify-between px-5">
          <Link
            to="/admin"
            aria-label="MG World admin"
            className="flex min-w-0 items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
          >
            <img
              src="/brand-logo.svg"
              alt="MG World"
              width={350}
              height={100}
              className="h-8 w-auto shrink-0"
            />
            <span className="rounded-md bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-700">
              Admin
            </span>
          </Link>

          <Link
            to="/"
            className="rounded-xl p-2 text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900 active:bg-ink-200 lg:hidden"
            aria-label="Back to store"
            title="Back to store"
          >
            <ArrowLeft className="h-[18px] w-[18px]" />
          </Link>
        </div>

        <nav className="grid grid-cols-3 gap-1 px-3 pb-3 lg:flex lg:flex-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-4">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex shrink-0 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2 py-2 text-xs font-medium transition-colors lg:flex-row lg:justify-start lg:gap-2.5 lg:px-3 lg:py-2.5 lg:text-sm ${
                  isActive
                    ? "bg-brand-50 text-brand-700"
                    : "text-ink-600 hover:bg-ink-100 hover:text-ink-900 active:bg-ink-200"
                }`
              }
            >
              <Icon className="h-[18px] w-[18px]" />
              {label}
            </NavLink>
          ))}

          <div className="mt-auto hidden space-y-2 border-t border-line pt-3 lg:block">
            <Link
              to="/"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900 active:bg-ink-200"
            >
              <ArrowLeft className="h-[18px] w-[18px]" />
              Back to store
            </Link>

            {user && (
              <div className="flex items-center gap-2.5 px-3 py-2">
                <Avatar
                  url={user.avatar}
                  name={user.name}
                  email={user.email}
                  className="h-8 w-8 text-xs"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink-800">
                    {user.name}
                  </p>
                  {user.email && (
                    <p className="truncate text-xs text-ink-400" title={user.email}>
                      {user.email}
                    </p>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className={buttonClass({
                variant: "secondary",
                size: "sm",
                className: "w-full",
              })}
            >
              <LogOut className="h-4 w-4" />
              Log out
            </button>
          </div>
        </nav>
      </aside>

      <main className="min-w-0 flex-1 overflow-x-auto p-4 sm:p-6 lg:p-8">
        <Outlet />
      </main>
    </div>
  );
}
