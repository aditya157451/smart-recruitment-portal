import { useEffect, useRef, useState } from "react";
import { API_BASE } from "../api/client";

// The certificate is an A4 landscape page (297 × 210 mm ≈ 1123 × 794 CSS px).
const PAGE_W = 1123;
const PAGE_H = 794;

export function CertificatePreview({ certId, onClose }: { certId: number; onClose: () => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Scale the full-size page down to fit the dialog width.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const obs = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / PAGE_W)));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-pine-950/60 p-4" role="dialog" aria-modal="true" aria-label="Certificate preview" onClick={onClose}>
      <div className="card flex max-h-full w-full max-w-5xl flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="font-medium">Demo certificate preview</div>
          <div className="flex gap-2">
            <a className="btn-primary" href={`${API_BASE}/admin/certificates/${certId}/pdf`}>Download PDF</a>
            <button className="btn-secondary" onClick={onClose}>Close</button>
          </div>
        </div>
        <div className="overflow-auto bg-mist p-4">
          <div ref={boxRef} className="mx-auto w-full">
            <div className="overflow-hidden bg-white shadow" style={{ width: PAGE_W * scale, height: PAGE_H * scale, margin: "0 auto" }}>
              <iframe
                title="Certificate"
                src={`${API_BASE}/admin/certificates/${certId}/preview`}
                style={{ width: PAGE_W, height: PAGE_H, transform: `scale(${scale})`, transformOrigin: "top left", border: 0 }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
