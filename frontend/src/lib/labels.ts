import type { CertificateType, Qualification, Status } from "../api/types";

export const STATUS_LABELS: Record<Status, string> = {
  pending: "Pending",
  shortlisted: "Shortlisted",
  rejected: "Rejected",
  selected: "Selected",
};

export const STATUS_ORDER: Status[] = ["pending", "shortlisted", "rejected", "selected"];

export const STATUS_STYLES: Record<Status, string> = {
  pending: "bg-slateblue-50 text-slateblue-800",
  shortlisted: "bg-marigold-100 text-marigold-800",
  rejected: "bg-brick-50 text-brick-800",
  selected: "bg-leaf-50 text-leaf-800",
};

export const STATUS_COLORS: Record<Status, string> = {
  pending: "#5b6b8c",
  shortlisted: "#f2a93b",
  rejected: "#c2453d",
  selected: "#2f855a",
};

export const STATUS_HINTS: Record<Status, string> = {
  pending: "Waiting for an HR reviewer",
  shortlisted: "Moved forward for the next round",
  rejected: "Not taken forward this time",
  selected: "Chosen for the role",
};

export const QUALIFICATION_LABELS: Record<Qualification, string> = {
  high_school: "High school",
  diploma: "Diploma",
  bachelors: "Bachelor's degree",
  masters: "Master's degree",
  doctorate: "Doctorate",
  other: "Other",
};

export const CERTIFICATE_LABELS: Record<CertificateType, string> = {
  demo_participation: "Participation (demo)",
  demo_assessment_completion: "Assessment completion (demo)",
  demo_shortlist_acknowledgement: "Shortlist acknowledgement (demo)",
};

export function formatDate(iso: string, withTime = false): string {
  const d = new Date(iso);
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
