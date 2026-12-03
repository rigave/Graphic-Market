import { useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Sparkles,
  LogOut,
  LayoutDashboard,
  Menu,
  X,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { notify } from "../lib/notify";
import { buttonClass } from "../components/ui/Button";
import Avatar from "../components/ui/Avatar";

const YEAR = new Date().getFullYear();

const navItems = [
  { to: "/products", label: "Products" },
  { to: "/ai", label: "AI Studio" },
  { to: "/pricing", label: "Pricing" },
];

const navClass = ({ isActive }) =>
  `whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
    isActive
      ? "bg-brand-50 text-brand-700"
      : "text-ink-600 hover:bg-ink-100 hover:text-ink-900 active:bg-ink-200"
  }`;

export default function MainLayout() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const handleLogout = async () => {
    await logout();
    notify.success("Logged out");
    navigate("/");
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-glass backdrop-blur-xl">
        <div className="container-page flex h-16 items-center justify-between gap-3">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-600 text-surface shadow-sm">
              <Sparkles className="h-[18px] w-[18px]" />
            </span>
            <span className="truncate text-[15px] font-semibold tracking-tight text-ink-900">
              Design Store
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {navItems.map((item) => (
              <NavLink key={item.to} to={item.to} className={navClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <>
                <Link
                  to="/profile"
                  aria-label="Your profile"
                  title="Your profile"
                  className="rounded-full ring-2 ring-transparent transition-shadow hover:ring-brand-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas active:ring-brand-300"
                >
                  <Avatar
                    url={user.avatar}
                    name={user.name}
                    email={user.email}
                    className="h-9 w-9 text-sm"
                  />
                </Link>
                <span className="hidden max-w-32 truncate text-sm text-ink-500 lg:inline">
                  {user.name}
                </span>
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="rounded-xl p-2 text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-800 active:bg-ink-200"
                    aria-label="Admin dashboard"
                    title="Admin dashboard"
                  >
                    <LayoutDashboard className="h-[18px] w-[18px]" />
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className={buttonClass({ variant: "secondary", size: "sm" })}
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Log out</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className={buttonClass({ variant: "ghost", size: "sm" })}
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className={buttonClass({ variant: "primary", size: "sm" })}
                >
                  Sign up
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="grid h-10 w-10 place-items-center rounded-xl text-ink-700 transition-colors hover:bg-ink-100 active:bg-ink-200 md:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {open && (
          <div
            id="mobile-nav"
            className="border-t border-line bg-surface/95 backdrop-blur-xl md:hidden"
          >
            <nav className="container-page flex flex-col gap-1 py-4" aria-label="Mobile">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-brand-50 text-brand-700"
                        : "text-ink-700 hover:bg-ink-100 active:bg-ink-200"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}

              <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
                {user ? (
                  <>
                    <Link
                      to="/profile"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-700 transition-colors hover:bg-ink-100 active:bg-ink-200"
                    >
                      <Avatar
                        url={user.avatar}
                        name={user.name}
                        email={user.email}
                        className="h-8 w-8 text-xs"
                      />
                      <span className="min-w-0 truncate">{user.name}</span>
                    </Link>
                    {isAdmin && (
                      <Link
                        to="/admin"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-700 transition-colors hover:bg-ink-100 active:bg-ink-200"
                      >
                        <LayoutDashboard className="h-[18px] w-[18px]" />
                        Admin dashboard
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className={buttonClass({
                        variant: "secondary",
                        size: "md",
                        className: "w-full",
                      })}
                    >
                      <LogOut className="h-4 w-4" />
                      Log out
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      to="/login"
                      className={buttonClass({
                        variant: "secondary",
                        size: "md",
                        className: "w-full",
                      })}
                    >
                      Log in
                    </Link>
                    <Link
                      to="/register"
                      className={buttonClass({
                        variant: "primary",
                        size: "md",
                        className: "w-full",
                      })}
                    >
                      Sign up
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-16 border-t border-line bg-surface">
        <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <Link to="/" className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-surface shadow-sm">
                <Sparkles className="h-[18px] w-[18px]" />
              </span>
              <span className="text-[15px] font-semibold tracking-tight text-ink-900">
                Design Store
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-sm text-ink-500">
              Templates, icons and AI-generated visuals for teams that need to
              ship.
            </p>
            <p className="mt-5 flex items-center gap-2 text-xs font-medium text-ink-500">
              <ShieldCheck className="h-4 w-4 text-success-600" />
              Secure payments by Razorpay
            </p>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-ink-900">Explore</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-ink-600">
              <li>
                <Link to="/products" className="hover:text-ink-900">
                  Browse designs
                </Link>
              </li>
              <li>
                <Link to="/ai" className="hover:text-ink-900">
                  AI Studio
                </Link>
              </li>
              <li>
                <Link to="/pricing" className="hover:text-ink-900">
                  Pricing
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-ink-900">Account</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-ink-600">
              <li>
                <Link to="/login" className="hover:text-ink-900">
                  Log in
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-ink-900">
                  Create account
                </Link>
              </li>
              <li>
                <Link to="/profile" className="hover:text-ink-900">
                  Your profile
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-line">
          <div className="container-page flex flex-col gap-2 py-5 text-xs text-ink-500 sm:flex-row sm:items-center sm:justify-between">
            <p>© {YEAR} Design Store.</p>
            <p>Prices in Indian rupees, taxes included where applicable.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
