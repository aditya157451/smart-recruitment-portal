import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { Status } from "../api/types";
import { Journey, stepsForStatus } from "../components/Journey";
import { Alert, Spinner, StatusBadge } from "../components/ui";
import { STATUS_HINTS, formatDate } from "../lib/labels";

interface Result {
  reference_id: string;
  full_name: string;
  status: Status;
  submitted_at: string;
  updated_at: string;
}

export default function StatusPage() {
  const [params] = useSearchParams();
  const [ref, setRef] = useState(params.get("ref") ?? "");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    if (!ref.trim() || !email.trim()) {
      setError("Enter both your reference ID and the email you applied with.");
      return;
    }
    setLoading(true);
    try {
      const r = await api.get<Result>("/applications/status", { params: { ref: ref.trim(), email: email.trim() } });
      setResult(r.data);
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-6 pt-6 md:grid-cols-2 md:gap-10">
      <div>
        <h1 className="text-[34px] font-bold leading-tight sm:text-[42px]">Where's my application?</h1>
        <p className="mt-2 max-w-sm text-ink/60">
          Enter the reference ID from your application pass and the email you used. Both have to match.
        </p>
        <form onSubmit={submit} className="card mt-7 space-y-4 p-6" noValidate>
          {error && <Alert>{error}</Alert>}
          <div>
            <label className="label" htmlFor="ref">Reference ID</label>
            <input id="ref" className="input tnum uppercase tracking-wide" placeholder="DRS-2026-XXXXXX" value={ref} onChange={(e) => setRef(e.target.value)} autoComplete="off" />
          </div>
          <div>
            <label className="label" htmlFor="lookup-email">Email</label>
            <input id="lookup-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <button className="btn-primary w-full py-3" disabled={loading}>
            {loading && <Spinner className="h-4 w-4" />} Check status
          </button>
        </form>
      </div>

      <div aria-live="polite">
        {result ? (
          <div className="card p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-display text-xl font-semibold">{result.full_name}</div>
                <div className="tnum text-sm text-ink/55">{result.reference_id}</div>
              </div>
              <StatusBadge status={result.status} size="lg" />
            </div>
            <p className="mt-4 text-ink/70">{STATUS_HINTS[result.status]}.</p>
            <div className="mt-7">
              <Journey steps={stepsForStatus(result.status)} tone="light" />
            </div>
            <dl className="mt-7 grid grid-cols-2 gap-4 border-t border-line pt-5 text-sm">
              <div>
                <dt className="text-ink/50">Submitted</dt>
                <dd className="font-medium">{formatDate(result.submitted_at)}</dd>
              </div>
              <div>
                <dt className="text-ink/50">Last updated</dt>
                <dd className="font-medium">{formatDate(result.updated_at)}</dd>
              </div>
            </dl>
          </div>
        ) : (
          <div className="flex h-full min-h-64 flex-col justify-center rounded-[28px] border-2 border-dashed border-line p-8">
            <p className="font-display text-lg font-semibold text-ink/70">Your progress shows here</p>
            <p className="mt-1 text-sm text-ink/50">Submitted, HR review, then a decision. Each stage lights up as your application moves.</p>
          </div>
        )}
      </div>
    </div>
  );
}
