import axios, { AxiosError } from "axios";
import type { ApiErrorBody } from "./types";

// Same-origin "/api/v1" by default: Vite proxies it in dev and nginx in Docker,
// so the httpOnly auth cookie works without cross-site cookie settings.
export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  timeout: 30000,
});

export class ApiError extends Error {
  status: number;
  code: string;
  fieldErrors: Record<string, string>;

  constructor(status: number, code: string, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  const ax = err as AxiosError<ApiErrorBody>;
  if (ax?.isAxiosError) {
    if (!ax.response) return new ApiError(0, "NETWORK", "Cannot reach the server. Check your connection and try again.");
    const body = ax.response.data?.error;
    const fieldErrors: Record<string, string> = {};
    body?.details?.forEach((d) => {
      if (d.field) fieldErrors[d.field.split(".")[0]] = d.message;
    });
    return new ApiError(ax.response.status, body?.code ?? "ERROR", body?.message ?? "Something went wrong.", fieldErrors);
  }
  return new ApiError(0, "ERROR", "Something went wrong.");
}

// Turn any API failure into an ApiError so pages can show a clear message.
api.interceptors.response.use(
  (r) => r,
  (err) => Promise.reject(toApiError(err)),
);
