import type { ReactNode } from "react";
import type { Status } from "../api/types";
import { STATUS_COLORS, STATUS_LABELS, STATUS_STYLES } from "../lib/labels";

export function Spinner({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" role="status" aria-label="Loading">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-20" />
      <path d="M22 12a10 10 0 00-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function PageLoader() {
  return (
    <div className="flex justify-center py-16 text-pine-700">
      <Spinner />
    </div>
  );
}

export function StatusBadge({ status, size = "sm" }: { status: Status; size?: "sm" | "lg" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold ${STATUS_STYLES[status]} ${
        size === "lg" ? "px-3.5 py-1.5 text-sm" : "px-2.5 py-0.5 text-xs"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_COLORS[status] }} aria-hidden />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function Alert({ kind = "error", children }: { kind?: "error" | "success" | "info" | "warning"; children: ReactNode }) {
  const styles = {
    error: "border-brick-600/30 bg-brick-50 text-brick-800",
    success: "border-leaf-600/30 bg-leaf-50 text-leaf-800",
    info: "border-pine-200 bg-pine-50 text-pine-900",
    warning: "border-marigold-500/40 bg-marigold-100 text-marigold-800",
  }[kind];
  return (
    <div role={kind === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${styles}`}>
      {children}
    </div>
  );
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1.5 text-[13px] font-medium text-brick-600">{message}</p>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[28px] font-bold leading-tight sm:text-[32px]">{title}</h1>
        {subtitle && <p className="mt-1 text-ink/60">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Empty({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <svg viewBox="0 0 64 64" className="mb-4 h-14 w-14 text-pine-200" fill="none" aria-hidden>
        <rect x="10" y="8" width="44" height="48" rx="8" stroke="currentColor" strokeWidth="3" />
        <path d="M20 22h24M20 32h24M20 42h14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {title && <p className="font-display text-lg font-semibold">{title}</p>}
      <p className="mt-1 max-w-sm text-sm text-ink/60">{children}</p>
    </div>
  );
}

export function Mark({ className = "h-9 w-9" }: { className?: string }) {
  // A path that bends forward: the application journey.
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <rect width="40" height="40" rx="12" fill="#0e3b3a" />
      <path d="M11 27c5 0 6-14 12-14 3.5 0 5 2.5 6 5" stroke="#f2a93b" strokeWidth="3.4" fill="none" strokeLinecap="round" />
      <circle cx="29" cy="22" r="3.2" fill="#f2a93b" />
    </svg>
  );
}
