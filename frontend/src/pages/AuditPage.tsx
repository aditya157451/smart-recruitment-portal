import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type ApiError } from "../api/client";
import type { AuditLog, Page } from "../api/types";
import { Alert, Empty, PageHeader, PageLoader } from "../components/ui";
import { formatDate } from "../lib/labels";

const ACTIONS = [
  "application.submitted",
  "application.status_changed",
  "application.remark_added",
  "resume.viewed",
  "certificate.generated",
  "certificate.downloaded",
  "ai.summary_generated",
  "auth.login",
  "auth.login_failed",
  "user.created",
  "user.updated",
];

const PAGE_SIZE = 50;

function describe(log: AuditLog): string {
  const d = log.details ?? {};
  if (log.action === "application.status_changed") return `${d.from} → ${d.to}`;
  if (log.action === "certificate.generated") return String(d.certificate_id ?? "");
  if (log.action === "application.submitted") return String(d.reference_id ?? "");
  if (log.action === "auth.login_failed") return String(d.email ?? "");
  if (log.action.startsWith("user.")) return Object.entries(d).map(([k, v]) => `${k}: ${v}`).join(", ");
  if (log.action === "ai.summary_generated") return `provider: ${d.provider}`;
  return "";
}

export default function AuditPage() {
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useQuery({
    queryKey: ["audit", action, page],
    queryFn: async () =>
      (await api.get<Page<AuditLog>>("/admin/audit-logs", { params: { action: action || undefined, page, page_size: PAGE_SIZE } })).data,
    placeholderData: keepPreviousData,
  });
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div>
      <PageHeader
        title="Audit log"
        subtitle="Admin only. Every important action, with who did it and when. Entries cannot be edited."
        actions={
          <select className="input w-64" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} aria-label="Filter by action">
            <option value="">All actions</option>
            {ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        }
      />
      {error && <Alert>{(error as ApiError).message}</Alert>}
      <div className="card overflow-hidden">
        {isLoading ? (
          <PageLoader />
        ) : !data?.items.length ? (
          <Empty>No audit entries.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-line text-sm">
              <thead className="border-b border-line text-left text-[13px] font-semibold text-ink/50">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">When</th>
                  <th className="px-5 py-3.5 font-semibold">User</th>
                  <th className="px-5 py-3.5 font-semibold">Action</th>
                  <th className="px-5 py-3.5 font-semibold">Target</th>
                  <th className="hidden px-4 py-3 md:table-cell">Details</th>
                  <th className="hidden px-4 py-3 lg:table-cell">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.items.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-ink/55">{formatDate(l.created_at, true)}</td>
                    <td className="px-4 py-2.5">{l.user?.full_name ?? <span className="text-ink/45">Public / system</span>}</td>
                    <td className="px-4 py-2.5 tnum text-xs font-semibold">{l.action}</td>
                    <td className="px-4 py-2.5">
                      {l.entity_type === "application" && l.entity_id ? (
                        <Link className="text-pine-700 hover:underline" to={`/hr/applications/${l.entity_id}`}>application #{l.entity_id}</Link>
                      ) : (
                        `${l.entity_type}${l.entity_id ? ` #${l.entity_id}` : ""}`
                      )}
                    </td>
                    <td className="hidden px-4 py-2.5 text-ink/65 md:table-cell">{describe(l)}</td>
                    <td className="hidden px-4 py-2.5 tnum text-xs font-semibold text-ink/45 lg:table-cell">{l.ip_address ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.total > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
            <span className="text-ink/55">Page {page} of {pages}</span>
            <div className="flex gap-2">
              <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <button className="btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
