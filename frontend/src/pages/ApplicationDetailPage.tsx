import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { API_BASE, api, type ApiError } from "../api/client";
import type { AISummary, ApplicationDetail, CertificateType, Status } from "../api/types";
import { Alert, PageLoader, Spinner, StatusBadge } from "../components/ui";
import { CertificatePreview } from "../components/CertificatePreview";
import {
  CERTIFICATE_LABELS,
  QUALIFICATION_LABELS,
  STATUS_LABELS,
  STATUS_ORDER,
  formatBytes,
  formatDate,
} from "../lib/labels";

export default function ApplicationDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const key = ["application", id];
  const { data: app, isLoading, error } = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get<ApplicationDetail>(`/admin/applications/${id}`)).data,
  });

  const [notice, setNotice] = useState<{ kind: "success" | "error" | "warning"; text: string } | null>(null);
  const [remark, setRemark] = useState("");
  const [certType, setCertType] = useState<CertificateType>("demo_participation");
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [showResume, setShowResume] = useState(false);
  const [ai, setAi] = useState<AISummary | null>(null);

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["applications"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
  };

  const statusMut = useMutation({
    mutationFn: async (status: Status) =>
      (await api.patch<ApplicationDetail>(`/admin/applications/${id}/status`, { status, version: app!.version })).data,
    onSuccess: (updated) => {
      qc.setQueryData(key, updated);
      refreshAll();
      setNotice({ kind: "success", text: `Status changed to ${STATUS_LABELS[updated.status]}.` });
    },
    onError: (e: ApiError) => {
      if (e.code === "VERSION_CONFLICT") {
        setNotice({ kind: "warning", text: "Another HR user changed this application while you were viewing it. The latest version has been loaded — please review and try again." });
        refreshAll();
      } else setNotice({ kind: "error", text: e.message });
    },
  });

  const remarkMut = useMutation({
    mutationFn: async () => (await api.post(`/admin/applications/${id}/remarks`, { body: remark })).data,
    onSuccess: () => {
      setRemark("");
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e: ApiError) => setNotice({ kind: "error", text: e.message }),
  });

  const certMut = useMutation({
    mutationFn: async () => (await api.post<{ id: number }>("/admin/certificates", { application_id: Number(id), certificate_type: certType })).data,
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: ["certificates"] });
      setPreviewId(c.id);
    },
    onError: (e: ApiError) => setNotice({ kind: "error", text: e.message }),
  });

  const aiMut = useMutation({
    mutationFn: async () => (await api.post<AISummary>(`/admin/applications/${id}/ai-summary`)).data,
    onSuccess: setAi,
    onError: (e: ApiError) => setNotice({ kind: "error", text: e.message }),
  });

  if (isLoading) return <PageLoader />;
  if (error || !app) return <Alert>{(error as ApiError)?.message ?? "Application not found."}</Alert>;

  const resumeUrl = `${API_BASE}/admin/applications/${app.id}/resume`;

  return (
    <div>
      <Link to="/hr/applications" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink/55 hover:text-ink">
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12.5 15 7.5 10l5-5" /></svg>
        All applications
      </Link>
      <div className="mt-4 mb-7 flex flex-wrap items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-pine-900 font-display text-lg font-bold text-marigold-400">
          {app.full_name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] font-bold leading-tight sm:text-[32px]">{app.full_name}</h1>
          <p className="text-ink/55">
            <span className="tnum">{app.reference_id}</span>, applied {formatDate(app.created_at, true)}
          </p>
        </div>
        <StatusBadge status={app.status} size="lg" />
      </div>
      {notice && (
        <div className="mb-4">
          <Alert kind={notice.kind}>{notice.text}</Alert>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-4 text-lg font-semibold">Candidate details</h2>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div><dt className="text-ink/55">Email</dt><dd>{app.email}</dd></div>
              <div><dt className="text-ink/55">Phone</dt><dd>{app.phone}</dd></div>
              <div><dt className="text-ink/55">Qualification</dt><dd>{QUALIFICATION_LABELS[app.qualification]}</dd></div>
              <div><dt className="text-ink/55">Experience</dt><dd>{Number(app.experience_years)} years</dd></div>
              <div className="sm:col-span-2">
                <dt className="text-ink/55">Skills</dt>
                <dd className="mt-1 flex flex-wrap gap-1.5">
                  {app.skills.map((s) => <span key={s} className="rounded-full bg-mist px-2.5 py-0.5 text-xs font-medium">{s}</span>)}
                </dd>
              </div>
              {app.experience_summary && (
                <div className="sm:col-span-2">
                  <dt className="text-ink/55">Experience summary</dt>
                  <dd className="mt-1 whitespace-pre-line">{app.experience_summary}</dd>
                </div>
              )}
            </dl>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Resume</h2>
                {app.resume && (
                  <p className="text-sm text-ink/55">{app.resume.original_filename}, {formatBytes(app.resume.size_bytes)}</p>
                )}
              </div>
              {app.resume && (
                <div className="flex gap-2">
                  <button className="btn-secondary" onClick={() => setShowResume(!showResume)}>{showResume ? "Hide" : "Preview"}</button>
                  <a className="btn-secondary" href={`${resumeUrl}?download=true`}>Download</a>
                </div>
              )}
            </div>
            {showResume && <iframe title="Resume preview" src={resumeUrl} className="mt-4 h-[70vh] min-h-[420px] w-full rounded-xl border border-line" />}
            <p className="mt-3 text-xs text-ink/45">Served only to signed-in staff. Each view is recorded in the audit log.</p>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">AI resume assistant <span className="ml-1 rounded bg-marigold-100 px-2 py-0.5 text-xs font-semibold text-marigold-800">bonus</span></h2>
                <p className="text-sm text-ink/55">Advisory summary only — it never changes the status.</p>
              </div>
              <button className="btn-secondary" disabled={aiMut.isPending} onClick={() => aiMut.mutate()}>
                {aiMut.isPending && <Spinner className="h-4 w-4" />} {ai ? "Regenerate" : "Generate summary"}
              </button>
            </div>
            {ai && (
              <div className="mt-4 space-y-3 text-sm">
                <Alert kind="warning">{ai.disclaimer}</Alert>
                <div><span className="text-ink/55">Provider:</span> {ai.provider}{ai.model ? ` (${ai.model})` : ""}</div>
                <div>
                  <div className="text-ink/55">Skills found</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">{ai.skills.map((s) => <span key={s} className="rounded bg-pine-50 px-2.5 py-0.5 text-xs font-medium text-pine-800">{s}</span>)}</div>
                </div>
                <div>
                  <div className="text-ink/55">Qualifications</div>
                  <ul className="mt-1 list-disc pl-5">{ai.qualifications.map((q) => <li key={q}>{q}</li>)}</ul>
                </div>
                <div>
                  <div className="text-ink/55">Experience highlights</div>
                  <ul className="mt-1 list-disc pl-5">{ai.experience_highlights.map((h) => <li key={h}>{h}</li>)}</ul>
                </div>
                <div>
                  <div className="text-ink/55">Possibly relevant job categories</div>
                  <ul className="mt-1 space-y-1">
                    {ai.suggested_categories.map((c) => (
                      <li key={c.category}><span className="font-medium">{c.category}</span> — {c.reason}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="mb-3 text-lg font-semibold">Internal remarks</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (remark.trim()) remarkMut.mutate();
              }}
              className="space-y-2"
            >
              <textarea className="input" rows={3} maxLength={2000} placeholder="Add a note for other HR staff (not visible to the candidate)" value={remark} onChange={(e) => setRemark(e.target.value)} />
              <div className="flex justify-end">
                <button className="btn-primary" disabled={!remark.trim() || remarkMut.isPending}>Add remark</button>
              </div>
            </form>
            <ul className="mt-4 divide-y divide-line">
              {app.remarks.length === 0 && <li className="py-3 text-sm text-ink/55">No remarks yet.</li>}
              {app.remarks.map((r) => (
                <li key={r.id} className="py-3 text-sm">
                  <div className="whitespace-pre-line">{r.body}</div>
                  <div className="mt-1 text-xs text-ink/55">{r.author.full_name}, {formatDate(r.created_at, true)}</div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="space-y-6">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-3 text-lg font-semibold">Change status</h2>
            <div className="grid grid-cols-2 gap-2">
              {STATUS_ORDER.map((s) => (
                <button
                  key={s}
                  disabled={s === app.status || statusMut.isPending}
                  onClick={() => {
                    if (window.confirm(`Change status to "${STATUS_LABELS[s]}"?`)) statusMut.mutate(s);
                  }}
                  aria-pressed={s === app.status}
                  className={`btn rounded-xl border py-2.5 ${s === app.status ? "border-pine-900 bg-pine-900 text-white disabled:opacity-100" : "border-line bg-white hover:border-pine-200 hover:bg-pine-50"}`}
                >
                  {STATUS_LABELS[s]}
                </button>
              ))}
            </div>
            <h3 className="mt-5 mb-2 text-sm font-medium text-ink/80">History</h3>
            <ol className="space-y-2 text-sm">
              {app.status_history.length === 0 && <li className="text-ink/55">No changes yet.</li>}
              {app.status_history.map((h) => (
                <li key={h.id} className="border-l-2 border-marigold-500 pl-3">
                  <div>{STATUS_LABELS[h.old_status]} → <span className="font-medium">{STATUS_LABELS[h.new_status]}</span></div>
                  <div className="text-xs text-ink/55">{h.user.full_name}, {formatDate(h.changed_at, true)}</div>
                </li>
              ))}
            </ol>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Demo certificate</h2>
            <p className="mb-3 text-xs text-brick-600">Sample template only — not a real employment or experience certificate.</p>
            <select className="input" value={certType} onChange={(e) => setCertType(e.target.value as CertificateType)}>
              {(Object.keys(CERTIFICATE_LABELS) as CertificateType[]).map((t) => (
                <option key={t} value={t}>{CERTIFICATE_LABELS[t]}</option>
              ))}
            </select>
            <button className="btn-primary mt-2 w-full" disabled={certMut.isPending} onClick={() => certMut.mutate()}>
              {certMut.isPending && <Spinner className="h-4 w-4 text-white" />} Generate demo certificate
            </button>
            <ul className="mt-4 space-y-2 text-sm">
              {app.certificates.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5">
                  <div>
                    <div className="tnum text-xs font-semibold">{c.certificate_id}</div>
                    <div className="text-xs text-ink/55">{CERTIFICATE_LABELS[c.certificate_type]}, {formatDate(c.issue_date)}</div>
                  </div>
                  <button className="text-xs text-pine-700 hover:underline" onClick={() => setPreviewId(c.id)}>Preview</button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {previewId !== null && <CertificatePreview certId={previewId} onClose={() => setPreviewId(null)} />}
    </div>
  );
}
