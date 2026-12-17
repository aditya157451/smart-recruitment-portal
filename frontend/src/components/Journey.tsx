import type { Status } from "../api/types";

export type StepState = "done" | "current" | "upcoming";

export interface Step {
  title: string;
  detail: string;
  state: StepState;
}

/** The three stages every application moves through. Reused on the apply page (static)
 *  and the tracking page (driven by the real status). */
export function stepsForStatus(status: Status | null): Step[] {
  const decided = status === "selected" || status === "rejected";
  const decisionDetail =
    status === "selected" ? "You were selected for the role." :
    status === "rejected" ? "The team decided not to move forward this time." :
    "You'll see the outcome here.";
  return [
    { title: "Submitted", detail: "Your details and resume are received.", state: status ? "done" : "current" },
    {
      title: status === "shortlisted" ? "Shortlisted" : "HR review",
      detail: status === "shortlisted" ? "You've moved forward to the next round." : "A reviewer reads your application.",
      state: !status ? "upcoming" : status === "pending" || status === "shortlisted" ? "current" : "done",
    },
    { title: "Decision", detail: decisionDetail, state: decided ? "done" : "upcoming" },
  ];
}

export function Journey({ steps, tone = "dark" }: { steps: Step[]; tone?: "dark" | "light" }) {
  const dark = tone === "dark";
  return (
    <ol className="relative space-y-6">
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        const dot =
          s.state === "done" ? "bg-marigold-500 text-ink" :
          s.state === "current" ? (dark ? "bg-white text-pine-900 ring-4 ring-marigold-500/40" : "bg-pine-900 text-white ring-4 ring-marigold-300") :
          dark ? "border border-white/30 text-white/60" : "border border-line bg-white text-ink/50";
        return (
          <li key={s.title} className="relative flex gap-4">
            {!last && (
              <span
                className={`absolute left-[15px] top-9 -bottom-6 w-0.5 ${s.state === "done" ? "bg-marigold-500" : dark ? "bg-white/15" : "bg-line"}`}
                aria-hidden
              />
            )}
            <span className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold ${dot}`}>
              {s.state === "done" ? (
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="m5 10.5 3.2 3L15 6.5" />
                </svg>
              ) : (
                i + 1
              )}
            </span>
            <div className="pt-0.5">
              <div className={`font-display text-[17px] font-semibold ${dark ? "text-white" : "text-ink"}`}>
                {s.title}
                {s.state === "current" && <span className="sr-only"> (current stage)</span>}
              </div>
              <p className={`text-sm ${dark ? "text-white/60" : "text-ink/60"}`}>{s.detail}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
