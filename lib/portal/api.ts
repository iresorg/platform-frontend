import { apiRequest } from "@/lib/http";
import type { Paginated } from "@/lib/incidents/types";
import type {
  PortalAcknowledgeResponse,
  PortalActionItem,
  PortalAssessmentsPage,
  PortalCaseDetail,
  PortalCaseListItem,
  PortalCaseStatus,
  PortalEndpoint,
  PortalOverview,
  PortalReport,
  PortalReportType,
} from "@/lib/portal/types";

function portalRequest(tenantId?: string): RequestInit | undefined {
  return tenantId ? { headers: { "X-Tenant-ID": tenantId } } : undefined;
}

export async function fetchPortalOverview(tenantId?: string): Promise<PortalOverview> {
  return apiRequest<PortalOverview>("/api/v1/portal/overview", portalRequest(tenantId));
}

export async function fetchPortalCases(params?: {
  status?: PortalCaseStatus;
  page?: number;
  page_size?: number;
}, tenantId?: string): Promise<Paginated<PortalCaseListItem>> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.page_size) qs.set("page_size", String(params.page_size));
  const q = qs.toString();
  return apiRequest<Paginated<PortalCaseListItem>>(`/api/v1/portal/cases${q ? `?${q}` : ""}`, portalRequest(tenantId));
}

export async function fetchPortalCase(id: string, tenantId?: string): Promise<PortalCaseDetail> {
  return apiRequest<PortalCaseDetail>(`/api/v1/portal/cases/${id}`, portalRequest(tenantId));
}

export async function fetchPortalEndpoints(tenantId?: string): Promise<PortalEndpoint[]> {
  return apiRequest<PortalEndpoint[]>("/api/v1/portal/endpoints", portalRequest(tenantId));
}

export function fetchPortalActionPlan(page: number, tenantId?: string): Promise<Paginated<PortalActionItem>> {
  return apiRequest(`/api/v1/portal/action-plan/?page=${page}`, portalRequest(tenantId));
}

export function fetchPortalAssessments(deviceId: string, page: number, tenantId?: string): Promise<PortalAssessmentsPage> {
  const params = new URLSearchParams({ device_id: deviceId, page: String(page) });
  return apiRequest(`/api/v1/portal/compliance/?${params}`, portalRequest(tenantId));
}

export function fetchPortalReport(reportType: PortalReportType, period: string, tenantId?: string): Promise<PortalReport> {
  const params = new URLSearchParams({ report_type: reportType, period });
  return apiRequest(`/api/v1/portal/reports/?${params}`, portalRequest(tenantId));
}

export async function acknowledgePortalCase(id: string, tenantId?: string, guidanceRevision?: number): Promise<PortalAcknowledgeResponse> {
  const revision = guidanceRevision === undefined ? "" : `?guidance_revision=${guidanceRevision}`;
  return apiRequest<PortalAcknowledgeResponse>(`/api/v1/portal/cases/${id}/acknowledge${revision}`, {
    ...portalRequest(tenantId),
    method: "POST",
    body: JSON.stringify({}),
  });
}
