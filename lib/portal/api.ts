import { apiRequest } from "@/lib/http";
import type { Paginated } from "@/lib/incidents/types";
import type {
  PortalAcknowledgeResponse,
  PortalCaseDetail,
  PortalCaseListItem,
  PortalCaseStatus,
  PortalEndpoint,
  PortalOverview,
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

export async function acknowledgePortalCase(id: string, tenantId?: string): Promise<PortalAcknowledgeResponse> {
  return apiRequest<PortalAcknowledgeResponse>(`/api/v1/portal/cases/${id}/acknowledge`, {
    ...portalRequest(tenantId),
    method: "POST",
    body: JSON.stringify({}),
  });
}
