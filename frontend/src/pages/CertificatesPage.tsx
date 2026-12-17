import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { API_BASE, api, type ApiError } from "../api/client";
import type { Certificate } from "../api/types";
import { CertificatePreview } from "../components/CertificatePreview";
import { Alert, Empty, PageHeader, PageLoader } from "../components/ui";
import { CERTIFICATE_LABELS, formatDate } from "../lib/labels";

export default function CertificatesPage() {
  const [previewId, setPreviewId] = useState<number | null>(null);
  const { data, isLoading, error } = useQuery({
    queryKey: ["certificates"],
    queryFn: async () => (await api.get<Certificate[]>("/admin/certificates", { params: { limit: 200 } })).data,
  });

  return (
    <div>
      <PageHeader
        title="Demo certificates"
        subtitle="Generate new ones from an application's page. All are sample templates, not real credentials."
      />
      {error && <Alert>{(error as ApiError).message}</Alert>}
      <div className="card overflow-hidden">
        {isLoading ? (
          <PageLoader />
        ) : !data?.length ? (
          <Empty>No demo certificates generated yet. Open an application and use “Generate demo certificate”.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-line text-sm">
              <thead className="border-b border-line text-left text-[13px] font-semibold text-ink/50">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Certificate ID</th>
                  <th className="px-5 py-3.5 font-semibold">Recipient</th>
                  <th className="hidden px-4 py-3 md:table-cell">Type</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Issued</th>
                  <th className="hidden px-4 py-3 lg:table-cell">By</th>
                  <th className="px-5 py-3.5 font-semibold" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 tnum text-xs font-semibold">{c.certificate_id}</td>
                    <td className="px-5 py-3.5 font-semibold">
                      <Link className="text-pine-700 hover:underline" to={`/hr/applications/${c.application_id}`}>{c.recipient_name}</Link>
                    </td>
                    <td className="hidden px-4 py-3 md:table-cell">{CERTIFICATE_LABELS[c.certificate_type]}</td>
                    <td className="hidden px-4 py-3 sm:table-cell">{formatDate(c.issue_date)}</td>
                    <td className="hidden px-4 py-3 lg:table-cell">{c.issuer.full_name}</td>
                    <td className="space-x-3 whitespace-nowrap px-4 py-3 text-right">
                      <button className="text-pine-700 hover:underline" onClick={() => setPreviewId(c.id)}>Preview</button>
                      <a className="text-pine-700 hover:underline" href={`${API_BASE}/admin/certificates/${c.id}/pdf`}>PDF</a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {previewId !== null && <CertificatePreview certId={previewId} onClose={() => setPreviewId(null)} />}
    </div>
  );
}
