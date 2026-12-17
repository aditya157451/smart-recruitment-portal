import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import type { ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Alert, Mark, Spinner } from "../components/ui";

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/hr";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-pine-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <svg className="pointer-events-none absolute -right-24 bottom-0 h-[520px] w-[520px] text-pine-800" viewBox="0 0 200 200" fill="none" aria-hidden>
          <path d="M10 170c45 0 50-130 105-130 32 0 46 22 55 45" stroke="currentColor" strokeWidth="22" strokeLinecap="round" />
          <circle cx="170" cy="120" r="16" className="text-marigold-500" fill="currentColor" />
        </svg>
        <Link to="/" className="relative flex items-center gap-2.5">
          <Mark />
          <span className="font-display text-lg font-bold">Smart Recruitment</span>
        </Link>
        <div className="relative max-w-md">
          <h1 className="text-[44px] font-bold leading-[1.05] text-white">Every application, one clear queue.</h1>
          <p className="mt-4 text-white/65">Review candidates, move them forward, leave notes for your team and keep a record of every decision.</p>
        </div>
      </div>

      <div className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <Link to="/" className="mb-10 flex items-center gap-2.5 lg:hidden">
            <Mark />
            <span className="font-display text-lg font-bold">Smart Recruitment</span>
          </Link>
          <h2 className="text-[30px] font-bold">Staff sign-in</h2>
          <p className="mt-1 text-ink/60">For HR reviewers and administrators.</p>
          <form onSubmit={submit} className="mt-8 space-y-4">
            {error && <Alert>{error}</Alert>}
            <div>
              <label className="label" htmlFor="login-email">Work email</label>
              <input id="login-email" type="email" autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <label className="label" htmlFor="login-password">Password</label>
              <input id="login-password" type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <button className="btn-primary w-full py-3" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />} Sign in
            </button>
          </form>
          <p className="mt-8 text-sm text-ink/55">
            Looking to apply? <Link to="/" className="font-semibold text-pine-700 underline-offset-4 hover:underline">Go to the application form</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
