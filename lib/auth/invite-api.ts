import { ApiError } from "@/lib/api-error";
import { apiRequest } from "@/lib/http";
import type { LoginData } from "@/lib/auth/real-types";

// /auth/invite/* — the public client-invite flow (backend "tenant
// invitation" handoff). Lookup and accept work before sign-in. Not to be
// confused with /invite/:token (lib/tenants), an authenticated
// tenant-membership join with no password step.
//
// The token is a secret: it only ever travels in a POST body here, never
// in a URL, so it stays out of server logs and analytics.

export interface InvitePreview {
  email: string;
  customer_name: string;
}

export interface AcceptInvitePayload {
  token: string;
  password: string;
}

function unwrapData<T>(res: T | { data: T }): T {
  return res && typeof res === "object" && "data" in res ? (res as { data: T }).data : (res as T);
}

// POST /auth/invite/lookup/. Throws ApiError 410 when the link is used or
// expired. Until lookup is deployed everywhere (staging answered 405 on
// 8 Dec 2026), a 404/405 falls back to the older GET /auth/invite/{token},
// which puts the token in the URL — drop the fallback once lookup is live.
export async function getInvitePreview(token: string): Promise<InvitePreview> {
  try {
    const res = await apiRequest<InvitePreview | { data: InvitePreview }>("/api/v1/auth/invite/lookup/", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    return unwrapData(res);
  } catch (err) {
    if (!(err instanceof ApiError) || (err.status !== 404 && err.status !== 405)) throw err;
  }
  const res = await apiRequest<InvitePreview | { data: InvitePreview }>(
    `/api/v1/auth/invite/${encodeURIComponent(token)}`
  );
  return unwrapData(res);
}

// The handoff puts access_token, refresh_token and active_tenant at the
// top level; earlier builds wrapped them in { data }. Accept either.
export async function acceptInvite(payload: AcceptInvitePayload): Promise<LoginData> {
  const res = await apiRequest<LoginData | { data: LoginData }>("/api/v1/auth/invite/accept/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return unwrapData(res);
}

// POST /admin/users/{id}/resend-invite/ — admin, or Tier 2 for a customer
// they're assigned to. The backend emails the new link itself.
export async function resendInvite(userId: string, tenantId: string): Promise<unknown> {
  return apiRequest<unknown>(`/api/v1/admin/users/${userId}/resend-invite/`, { method: "POST", headers: { "X-Tenant-ID": tenantId } });
}
