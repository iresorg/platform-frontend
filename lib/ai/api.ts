import { getStoredUser } from "@/lib/auth/storage";
import { apiRequest } from "@/lib/http";
import type {
  AnalysisDraft,
  AnalysisDraftDetail,
  AnalysisJob,
  AnalysisSubjectType,
  ApproveDraftPayload,
  Paginated,
} from "@/lib/ai/types";

// Every AI route scopes to a tenant through this header rather than the
// token alone. The active tenant is the one the user switched into.
export function tenantHeaders(): Record<string, string> {
  const tenantId = getStoredUser()?.customer_id;
  return tenantId ? { "X-Tenant-ID": tenantId } : {};
}

const subjectPath = (type: AnalysisSubjectType) => (type === "alert" ? "alerts" : type==="finding"?"findings":"cases");

// The same key must be sent again when retrying the same submission.
export function requestAnalysis(type: AnalysisSubjectType, id: string, idempotencyKey: string): Promise<AnalysisJob> {
  return apiRequest<AnalysisJob>(`/api/v1/${subjectPath(type)}/${id}/ai/analyse/`, {
    method: "POST",
    headers: { ...tenantHeaders(), "Idempotency-Key": idempotencyKey },
  });
}

export function fetchAnalysisJob(id: string): Promise<AnalysisJob> {
  return apiRequest<AnalysisJob>(`/api/v1/ai/jobs/${id}/`, { headers: tenantHeaders() });
}

export function fetchDrafts(page = 1): Promise<Paginated<AnalysisDraft>> {
  return apiRequest<Paginated<AnalysisDraft>>(`/api/v1/ai/drafts/?page=${page}`, { headers: tenantHeaders() });
}

export function fetchDraft(id: string): Promise<AnalysisDraftDetail> {
  return apiRequest<AnalysisDraftDetail>(`/api/v1/ai/drafts/${id}/`, { headers: tenantHeaders() });
}

export function editDraft(id: string, revision: number, summary: string): Promise<AnalysisDraftDetail> {
  return apiRequest<AnalysisDraftDetail>(`/api/v1/ai/drafts/${id}/`, {
    method: "PATCH",
    headers: tenantHeaders(),
    body: JSON.stringify({ revision, summary }),
  });
}

export function approveDraft(id: string, payload: ApproveDraftPayload): Promise<AnalysisDraftDetail> {
  return apiRequest<AnalysisDraftDetail>(`/api/v1/ai/drafts/${id}/approve/`, {
    method: "POST",
    headers: tenantHeaders(),
    body: JSON.stringify(payload),
  });
}

export function denyDraft(id: string, revision: number): Promise<AnalysisDraftDetail> {
  return apiRequest<AnalysisDraftDetail>(`/api/v1/ai/drafts/${id}/deny/`, {
    method: "POST",
    headers: tenantHeaders(),
    body: JSON.stringify({ revision }),
  });
}
