import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api, type ApiError } from "../api/client";
import type { ApplicationListItem, Page, Qualification, Status } from "../api/types";
import { Alert, Empty, PageHeader, PageLoader, StatusBadge } from "../components/ui";
import { QUALIFICATION_LABELS, STATUS_COLORS, STATUS_LABELS, STATUS_ORDER, formatDate } from "../lib/labels";

const PAGE_SIZE = 15;

function Avatar({ name }: { name: string }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  // Stable tint per name so the list is easy to scan.
  const tints = ["bg-pine-100 text-pine-800", "bg-marigold-100 text-marigold-800", "bg-slateblue-50 text-slateblue-800", "bg-leaf-50 text-leaf-800"];
  const tint = tints[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % tints.length];
  return <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold ${tint}`}>{initials}</span>;
}

export default function ApplicationsPage() {
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const status = params.get("status") ?? "";
  const qualification = params.get("qualification") ?? "";
  const sort = params.get("sort") ?? "newest";
  const page = Number(params.get("page") ?? 1);
  const [term, setTerm] = useState(search);

  function update(next: Record<string, string>) {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setParams(p, { replace: true });
  }

  // Debounce typing so we don't hit the API on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      if (term !== search) update({ search: term, page: "1" });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["applications", { search, status, qualification, sort, page }],
    queryFn: async () =>
      (
        await api.get<Page<ApplicationListItem>>("/admin/applications", {
          params: { search: search || undefined, status: status || undefined, qualification: qualification || undefined, sort, page, page_size: PAGE_SIZE },
        })
      ).data,
    placeholderData: keepPreviousData,
  });

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const hasFilters = search || status || qualification;

  const chip = (value: string, label: string, color?: string) => {
    const active = status === value;
    return (
      <button
        key={value || "all"}
        onClick={() => update({ status: value, page: "1" })}
        aria-pressed={active}
        className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
          active ? "bg-pine-900 text-white" : "bg-white text-ink/70 ring-1 ring-line hover:text-ink hover:ring-pine-200"
        }`}
      >
        {color && <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden />}
        {label}
      </button>
    );
  };

  return (
    <div>
      <PageHeader
        title="Applications"
        subtitle={data ? `${data.total} ${data.total === 1 ? "application matches" : "applications match"} your filters` : undefined}
      />

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Filter by status">
        {chip("", "All")}
        {STATUS_ORDER.map((s) => chip(s, STATUS_LABELS[s], STATUS_COLORS[s]))}
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div className="relative">
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink/40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input className="input pl-10" placeholder="Search by name, email, reference ID or skill" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Search applications" />
        </div>
        <select className="input" value={qualification} onChange={(e) => update({ qualification: e.target.value, page: "1" })} aria-label="Filter by qualification">
          <option value="">Any qualification</option>
          {(Object.keys(QUALIFICATION_LABELS) as Qualification[]).map((q) => (
            <option key={q} value={q}>{QUALIFICATION_LABELS[q]}</option>
          ))}
        </select>
        <select className="input" value={sort} onChange={(e) => update({ sort: e.target.value })} aria-label="Sort applications">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="name">Name, A to Z</option>
          <option value="experience">Most experience</option>
        </select>
      </div>

      {error && <div className="mb-4"><Alert>{(error as ApiError).message}</Alert></div>}

      <div className={`card overflow-hidden transition-opacity ${isFetching && !isLoading ? "opacity-60" : ""}`}>
        {isLoading ? (
          <PageLoader />
        ) : !data || data.items.length === 0 ? (
          <Empty title="No matching applications">
            {hasFilters ? (
              <>
                Try a different search or{" "}
                <button className="font-semibold text-pine-700 underline underline-offset-4" onClick={() => { setTerm(""); setParams({}, { replace: true }); }}>
                  clear all filters
                </button>.
              </>
            ) : (
              "Applications appear here as soon as candidates submit them."
            )}
          </Empty>
        ) : (
          <>
            {/* Phones: stacked cards */}
            <ul className="divide-y divide-line md:hidden">
              {data.items.map((a) => (
                <li key={a.id}>
                  <Link to={`/hr/applications/${a.id}`} className="flex gap-3 p-4 active:bg-pine-50">
                    <Avatar name={a.full_name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="truncate font-semibold">{a.full_name}</span>
                        <StatusBadge status={a.status as Status} />
                      </div>
                      <div className="truncate text-sm text-ink/55">{QUALIFICATION_LABELS[a.qualification]}, {Number(a.experience_years)} yr</div>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {a.skills.slice(0, 3).map((s) => (
                          <span key={s} className="rounded-full bg-mist px-2 py-0.5 text-xs font-medium">{s}</span>
                        ))}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>

            {/* Tablet and up: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-[13px] font-semibold text-ink/50">
                    <th className="px-5 py-3.5 font-semibold">Candidate</th>
                    <th className="px-5 py-3.5 font-semibold">Qualification</th>
                    <th className="hidden px-5 py-3.5 font-semibold lg:table-cell">Skills</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Experience</th>
                    <th className="px-5 py-3.5 font-semibold">Status</th>
                    <th className="hidden px-5 py-3.5 font-semibold xl:table-cell">Applied</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.items.map((a) => (
                    <tr key={a.id} className="group relative transition-colors hover:bg-pine-50/60">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar name={a.full_name} />
                          <div className="min-w-0">
                            <Link to={`/hr/applications/${a.id}`} className="font-semibold text-ink after:absolute after:inset-0 group-hover:text-pine-700">
                              {a.full_name}
                            </Link>
                            <div className="truncate text-[13px] text-ink/50">{a.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-ink/75">{QUALIFICATION_LABELS[a.qualification]}</td>
                      <td className="hidden px-5 py-3.5 lg:table-cell">
                        <div className="flex max-w-xs flex-wrap gap-1">
                          {a.skills.slice(0, 3).map((s) => (
                            <span key={s} className="rounded-full bg-mist px-2 py-0.5 text-xs font-medium">{s}</span>
                          ))}
                          {a.skills.length > 3 && <span className="px-1 text-xs text-ink/45">+{a.skills.length - 3}</span>}
                        </div>
                      </td>
                      <td className="tnum px-5 py-3.5 text-right">{Number(a.experience_years)} yr</td>
                      <td className="px-5 py-3.5"><StatusBadge status={a.status as Status} /></td>
                      <td className="hidden px-5 py-3.5 text-ink/55 xl:table-cell">{formatDate(a.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {data && data.total > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3.5 text-sm">
            <span className="tnum text-ink/55">Page {page} of {pages}</span>
            <div className="flex gap-2">
              <button className="btn-secondary px-4 py-1.5" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Previous</button>
              <button className="btn-secondary px-4 py-1.5" disabled={page >= pages} onClick={() => update({ page: String(page + 1) })}>Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
