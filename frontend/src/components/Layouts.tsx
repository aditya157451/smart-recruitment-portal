import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Mark } from "./ui";

function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <Mark />
      <span className={`font-display text-[17px] font-bold leading-none ${light ? "text-white" : "text-ink"}`}>
        Smart Recruitment
      </span>
    </Link>
  );
}

export function PublicLayout() {
  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
      isActive ? "bg-pine-900 text-white" : "text-ink/70 hover:bg-white hover:text-ink"
    }`;
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Brand />
        <nav className="flex items-center gap-1" aria-label="Main">
          <NavLink to="/" end className={linkCls}>Apply</NavLink>
          <NavLink to="/status" className={linkCls}>Track</NavLink>
          <Link to="/hr/login" className="hidden rounded-full px-3.5 py-1.5 text-sm font-semibold text-ink/50 hover:text-ink sm:inline-flex">
            Staff sign-in
          </Link>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
        <Outlet />
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-[13px] text-ink/50 sm:px-6">
          <span>Technical assessment demo with synthetic data only.</span>
          <Link to="/hr/login" className="font-semibold hover:text-ink sm:hidden">Staff sign-in</Link>
        </div>
      </footer>
    </div>
  );
}

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);

const NAV = [
  { to: "/hr", label: "Overview", end: true, admin: false, icon: icon(<><path d="M4 19V10M10 19V5M16 19v-7M22 19H2" /></>) },
  { to: "/hr/applications", label: "Applications", end: false, admin: false, icon: icon(<><rect x="4" y="3" width="16" height="18" rx="3" /><path d="M8 8h8M8 12h8M8 16h5" /></>) },
  { to: "/hr/certificates", label: "Demo certificates", end: false, admin: false, icon: icon(<><circle cx="12" cy="9" r="5" /><path d="M9 13.5 8 21l4-2 4 2-1-7.5" /></>) },
  { to: "/hr/users", label: "Users", end: false, admin: true, icon: icon(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.8 2.6 2.6 3 5.2" /></>) },
  { to: "/hr/audit", label: "Audit log", end: false, admin: true, icon: icon(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>) },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [location.pathname]);

  const links = NAV.filter((n) => !n.admin || user?.role === "admin");
  const initials = (user?.full_name ?? "?").split(" ").map((p) => p[0]).slice(0, 2).join("");

  const sidebar = (
    <div className="flex h-full flex-col bg-pine-900 px-4 py-5 text-white">
      <div className="px-2"><Brand light /></div>
      <nav className="mt-8 flex flex-col gap-1" aria-label="Dashboard">
        {links.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              `relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                isActive ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute -left-4 top-2 bottom-2 w-1 rounded-r-full bg-marigold-500" aria-hidden />}
                <span className={isActive ? "text-marigold-400" : ""}>{n.icon}</span>
                {n.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto rounded-2xl bg-pine-950/60 p-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-marigold-500 font-display text-sm font-bold text-ink">
            {initials}
          </span>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{user?.full_name}</div>
            <div className="text-xs text-white/50">{user?.role === "admin" ? "Administrator" : "HR reviewer"}</div>
          </div>
        </div>
        <button
          className="mt-3 w-full rounded-full border border-white/15 py-1.5 text-sm font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          onClick={async () => {
            await logout();
            navigate("/hr/login");
          }}
        >
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      <div className={`fixed inset-0 z-40 lg:hidden ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
        <div className={`absolute inset-0 bg-pine-950/50 transition-opacity ${open ? "opacity-100" : "opacity-0"}`} onClick={() => setOpen(false)} />
        <div className={`absolute inset-y-0 left-0 w-72 transition-transform duration-300 ease-out-soft ${open ? "translate-x-0" : "-translate-x-full"}`}>
          {sidebar}
        </div>
      </div>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-mist/90 px-4 py-3 backdrop-blur lg:hidden">
        <button className="btn-secondary px-3 py-2" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M4 7h16M4 12h16M4 17h10" />
          </svg>
        </button>
        <Brand />
        <span className="w-10" />
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        <Outlet />
      </main>
    </div>
  );
}
