import { useState } from "react";
import { Link } from "react-router-dom";
import { formatDate } from "../lib/labels";
import { Mark } from "./ui";

interface Props {
  referenceId: string;
  name: string;
  email: string;
  submittedAt: string;
  onAnother: () => void;
}

/** Ticket-style confirmation. The stub carries the reference ID candidates need later. */
export function ApplicationPass({ referenceId, name, email, submittedAt, onAnother }: Props) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(referenceId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl pt-6">
      <h1 className="text-center text-[34px] font-bold leading-tight sm:text-[44px]">You're in the queue.</h1>
      <p className="mx-auto mt-2 max-w-md text-center text-ink/60">
        Keep this pass. You need the reference ID and your email to check where your application is.
      </p>

      {/* The slot the pass prints out of */}
      <div className="mx-auto mt-10 h-3 w-[92%] rounded-full bg-pine-900 shadow-[inset_0_2px_4px_rgb(0_0_0/0.4)]" aria-hidden />
      <div className="pass-print relative -mt-1.5 sm:flex">
        <div className="pointer-events-none absolute inset-0 rounded-[22px] shadow-[0_24px_60px_-28px_rgb(14_59_58/0.45)]" aria-hidden />
        {/* Main part */}
        <div className="relative flex-1 rounded-t-[22px] bg-white p-6 sm:rounded-l-[22px] sm:rounded-tr-none sm:p-8">
          <div className="flex items-center gap-2.5">
            <Mark className="h-7 w-7" />
            <span className="font-display font-semibold">Application pass</span>
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
            <div className="col-span-2">
              <dt className="text-ink/50">Candidate</dt>
              <dd className="font-display text-xl font-semibold">{name}</dd>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <dt className="text-ink/50">Email</dt>
              <dd className="font-medium [overflow-wrap:anywhere]">{email}</dd>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <dt className="text-ink/50">Submitted</dt>
              <dd className="font-medium">{formatDate(submittedAt, true)}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-ink/50">Current stage</dt>
              <dd className="mt-1 flex items-center gap-2 font-medium">
                <span className="h-2 w-2 rounded-full bg-slateblue-600" aria-hidden />
                Waiting for HR review
              </dd>
            </div>
          </dl>
        </div>

        {/* Perforation */}
        <div className="relative h-6 bg-white sm:h-auto sm:w-6" aria-hidden>
          <span className="absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-mist sm:left-1/2 sm:-top-3 sm:translate-y-0 sm:-translate-x-1/2" />
          <span className="absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-mist sm:left-1/2 sm:top-auto sm:-bottom-3 sm:right-auto sm:translate-y-0 sm:-translate-x-1/2" />
          <span className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-line sm:inset-x-auto sm:inset-y-5 sm:left-1/2 sm:top-5 sm:border-t-0 sm:border-l-2" />
        </div>

        {/* Stub */}
        <div className="flex flex-col justify-between gap-5 rounded-b-[22px] bg-marigold-500 p-6 sm:w-72 sm:rounded-r-[22px] sm:rounded-bl-none sm:p-7">
          <div>
            <div className="text-sm font-semibold text-ink/70">Reference ID</div>
            <div className="tnum mt-1 whitespace-nowrap font-display text-[24px] font-bold leading-tight tracking-tight text-ink" data-testid="reference-id">
              {referenceId}
            </div>
          </div>
          <button onClick={copy} className="btn bg-ink text-white hover:bg-pine-950">
            {copied ? "Copied" : "Copy reference ID"}
          </button>
        </div>
      </div>

      <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link to={`/status?ref=${encodeURIComponent(referenceId)}`} className="btn-primary">Track this application</Link>
        <button className="btn-secondary" onClick={onAnother}>Submit another application</button>
      </div>
    </div>
  );
}
