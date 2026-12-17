import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, type ApiError } from "../api/client";
import type { AnalyticsSummary, Qualification, Status } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Alert, PageHeader, PageLoader } from "../components/ui";
import { QUALIFICATION_LABELS, STATUS_COLORS, STATUS_LABELS } from "../lib/labels";

const axis = { fontSize: 12, fill: "rgb(19 34 33 / 0.55)" };
const tooltip = {
  contentStyle: { borderRadius: 12, border: "1px solid #dfe7e5", boxShadow: "0 10px 30px -12px rgb(14 59 58 / 0.3)", fontSize: 13 },
  cursor: { fill: "rgb(14 59 58 / 0.05)" },
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function OverviewPage() {
  const { user } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ["analytics"],
    queryFn: async () => (await api.get<AnalyticsSummary>("/admin/analytics/summary")).data,
  });

  if (isLoading) return <PageLoader />;
  if (error || !data) return <Alert>{(error as ApiError)?.message ?? "Could not load analytics."}</Alert>;

  const statusData = data.by_status.map((s) => ({ name: STATUS_LABELS[s.key as Status], key: s.key as Status, count: s.count }));
  const qualData = data.by_qualification.map((q) => ({ name: QUALIFICATION_LABELS[q.key as Qualification], count: q.count }));
  const dailyData = data.last_30_days.map((d) => ({
    date: new Date(d.key).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
    count: d.count,
  }));
  const last7 = data.last_30_days.slice(-7).reduce((n, d) => n + d.count, 0);
  const pending = statusData.find((s) => s.key === "pending")?.count ?? 0;
  const firstName = user?.full_name.split(" ")[0] ?? "";

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        subtitle={
          pending > 0 ? (
            <>
              <Link to="/hr/applications?status=pending" className="font-semibold text-pine-700 underline-offset-4 hover:underline">
                {pending} application{pending === 1 ? "" : "s"}
              </Link>{" "}
              {pending === 1 ? "is" : "are"} waiting for review.
            </>
          ) : (
            "Nothing is waiting for review."
          )
        }
      />

      {/* Pipeline: the whole funnel in one bar */}
      <section className="card overflow-hidden" aria-labelledby="pipeline-title">
        <div className="flex flex-wrap items-end justify-between gap-6 p-6 sm:p-8">
          <div>
            <h2 id="pipeline-title" className="text-base font-semibold text-ink/60">Applications received</h2>
            <div className="tnum mt-1 font-display text-[56px] font-bold leading-none" data-testid="total">{data.total}</div>
          </div>
          <div className="text-right text-sm text-ink/60">
            <div className="tnum font-display text-2xl font-bold text-ink">+{last7}</div>
            in the last 7 days
          </div>
        </div>
        <div className="px-6 sm:px-8">
          <div className="flex h-4 w-full overflow-hidden rounded-full bg-mist" role="img" aria-label={statusData.map((s) => `${s.name} ${s.count}`).join(", ")}>
            {statusData.map((s) =>
              s.count > 0 ? (
                <div key={s.key} style={{ width: `${(s.count / Math.max(1, data.total)) * 100}%`, background: STATUS_COLORS[s.key] }} className="h-full first:rounded-l-full last:rounded-r-full" />
              ) : null,
            )}
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 border-t border-line sm:grid-cols-4">
          {statusData.map((s) => (
            <Link
              key={s.key}
              to={`/hr/applications?status=${s.key}`}
              className="group border-line p-5 transition-colors hover:bg-pine-50 sm:p-6 [&:not(:last-child)]:border-r max-sm:[&:nth-child(2)]:border-r-0 max-sm:[&:nth-child(-n+2)]:border-b"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-ink/65">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLORS[s.key] }} aria-hidden />
                {s.name}
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="tnum font-display text-3xl font-bold">{s.count}</span>
                <span className="tnum text-sm text-ink/45">{data.total ? Math.round((s.count / data.total) * 100) : 0}%</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <section className="card p-6 xl:col-span-3">
          <h2 className="text-lg font-semibold">New applications per day</h2>
          <p className="mb-5 text-sm text-ink/55">Last 30 days</p>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={dailyData} margin={{ left: -24, right: 4 }}>
              <CartesianGrid vertical={false} stroke="#e8eeec" />
              <XAxis dataKey="date" tick={axis} tickLine={false} axisLine={false} interval={5} />
              <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
              <Tooltip {...tooltip} />
              <Bar dataKey="count" name="Applications" fill="#1d6461" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </section>

        <section className="card p-6 xl:col-span-2">
          <h2 className="text-lg font-semibold">By qualification</h2>
          <p className="mb-5 text-sm text-ink/55">Highest qualification stated on the form</p>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={qualData} layout="vertical" margin={{ left: 8, right: 8 }}>
              <CartesianGrid horizontal={false} stroke="#e8eeec" />
              <XAxis type="number" allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="name" width={112} tick={axis} tickLine={false} axisLine={false} />
              <Tooltip {...tooltip} />
              <Bar dataKey="count" name="Applications" radius={[0, 5, 5, 0]}>
                {qualData.map((q, i) => (
                  <Cell key={q.name} fill={i === qualData.reduce((m, x, j, a) => (x.count > a[m].count ? j : m), 0) ? "#f2a93b" : "#b7d6d1"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </section>
      </div>
    </div>
  );
}
