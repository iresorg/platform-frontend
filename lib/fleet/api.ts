import { apiRequest } from "@/lib/http";
import type { CreateEnrollmentTokenInput, EnrollmentToken, FleetDevice } from "@/lib/fleet/types";

function tenantRequest(tenantId?: string): RequestInit | undefined {
  return tenantId ? { headers: { "X-Tenant-ID": tenantId } } : undefined;
}

export async function fetchFleetTokens(tenantId?: string): Promise<EnrollmentToken[]> {
  return apiRequest<EnrollmentToken[]>("/api/v1/fleet/tokens/", tenantRequest(tenantId));
}

export async function createFleetToken(input: CreateEnrollmentTokenInput, tenantId?: string): Promise<EnrollmentToken> {
  return apiRequest<EnrollmentToken>("/api/v1/fleet/tokens/", {
    ...tenantRequest(tenantId),
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function revokeFleetToken(id: string, tenantId?: string): Promise<EnrollmentToken> {
  return apiRequest<EnrollmentToken>(`/api/v1/fleet/tokens/${id}/`, {
    ...tenantRequest(tenantId),
    method: "PATCH",
    body: JSON.stringify({ is_revoked: true }),
  });
}

export async function fetchFleetDevices(tenantId?: string): Promise<FleetDevice[]> {
  return apiRequest<FleetDevice[]>("/api/v1/fleet/devices/", tenantRequest(tenantId));
}
