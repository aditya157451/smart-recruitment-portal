// Mirrors the Pydantic schemas in backend/app/schemas.
export type Role = "admin" | "hr";
export type Status = "pending" | "shortlisted" | "rejected" | "selected";
export type Qualification = "high_school" | "diploma" | "bachelors" | "masters" | "doctorate" | "other";
export type CertificateType =
  | "demo_participation"
  | "demo_assessment_completion"
  | "demo_shortlist_acknowledgement";

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  is_active: boolean;
  created_at: string;
}

export interface UserBrief {
  id: number;
  full_name: string;
}

export interface ApplicationListItem {
  id: number;
  reference_id: string;
  full_name: string;
  email: string;
  qualification: Qualification;
  skills: string[];
  experience_years: string;
  status: Status;
  created_at: string;
}

export interface Remark {
  id: number;
  body: string;
  created_at: string;
  author: UserBrief;
}

export interface StatusHistoryItem {
  id: number;
  old_status: Status;
  new_status: Status;
  changed_at: string;
  user: UserBrief;
}

export interface Certificate {
  id: number;
  certificate_id: string;
  application_id: number;
  recipient_name: string;
  certificate_type: CertificateType;
  issue_date: string;
  created_at: string;
  issuer: UserBrief;
}

export interface ApplicationDetail extends ApplicationListItem {
  phone: string;
  experience_summary: string | null;
  version: number;
  updated_at: string;
  resume: { original_filename: string; size_bytes: number; uploaded_at: string } | null;
  remarks: Remark[];
  status_history: StatusHistoryItem[];
  certificates: Certificate[];
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface CountItem {
  key: string;
  count: number;
}

export interface AnalyticsSummary {
  total: number;
  by_status: CountItem[];
  by_qualification: CountItem[];
  last_30_days: CountItem[];
}

export interface AuditLog {
  id: number;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
  user: UserBrief | null;
}

export interface AISummary {
  provider: string;
  model: string | null;
  skills: string[];
  qualifications: string[];
  experience_highlights: string[];
  suggested_categories: { category: string; reason: string }[];
  disclaimer: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: { field: string | null; message: string }[] };
}
