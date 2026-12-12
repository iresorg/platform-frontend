import { ApiError } from "@/lib/api-error";
import { API_BASE_URL } from "@/lib/config";
import {
  clearAuth,
  getStoredRefreshToken,
  getStoredToken,
  getStoredUser,
  storeAuth,
  storeRefreshToken,
} from "@/lib/auth/storage";

function apiUrl(path: string): string {
  const base = (API_BASE_URL ?? "").replace(/\/+$/, "");
  return `${base}${path}`;
}

// Every auth failure the backend answers with — confirmed live: a missing
// token is 401 NOT_AUTHENTICATED, an expired or invalid one is 401
// AUTHENTICATION_FAILED. Status alone (401) is now enough on its own; this
// is kept as a defensive fallback in case something ever answers 403
// instead with one of these codes.
const AUTH_FAILURE_CODES = new Set(["NOT_AUTHENTICATED", "AUTHENTICATION_FAILED"]);

// One renewal at a time: when several requests hit an expired token at
// once, they all wait on the same /auth/token/refresh call (the backend
// rotates refresh tokens, so a second concurrent call would fail).
let refreshInFlight: Promise<string | null> | null = null;

// Swaps the refresh token for a new access + refresh token pair. Resolves
// to the new access token, or null when the session can't be renewed.
// Calls fetch directly rather than apiRequest, so a failing refresh can't
// trigger another refresh.
function renewAccessToken(): Promise<string | null> {
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) return Promise.resolve(null);
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const res = await fetch(apiUrl("/api/v1/auth/token/refresh"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) return null;
      const body = await res.json();
      const data = body?.data ?? body;
      if (typeof data?.access_token !== "string" || !data.access_token) return null;
      // Signed out, or signed in again, while this was in flight.
      if (getStoredRefreshToken() !== refreshToken) return getStoredToken();
      const user = getStoredUser();
      if (!user) return null;
      storeAuth(data.access_token, user);
      storeRefreshToken(data.refresh_token);
      window.dispatchEvent(new Event("ires:token-refreshed"));
      return data.access_token as string;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

// Single fetch wrapper for every real-backend module. The backend
// authenticates with `Authorization: Bearer <access_token>` (returned by
// POST /auth/login) — despite the `--cookie sessionid=` in its curl
// examples, it sets no cookie and rejects cookie-only requests.
//
// `token` overrides the stored one; needed right after login, before the
// token has been persisted.
//
// When the access token has expired (401), the session is renewed once
// with the stored refresh token and the request retried; only if that
// fails is the user signed out.
export async function apiRequest<T>(
  path: string,
  init?: RequestInit,
  token?: string
): Promise<T> {
  return send<T>(path, init, token ?? getStoredToken(), token === undefined || token === getStoredToken());
}

async function send<T>(
  path: string,
  init: RequestInit | undefined,
  authToken: string | null,
  mayRenew: boolean
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(
      "Couldn't reach the backend — check your connection, or that the server allows this origin (CORS).",
      0
    );
  }

  if (!res.ok) {
    let message = res.statusText || "Request failed";
    let code: string | undefined;
    try {
      const body = await res.json();
      if (typeof body?.error?.message === "string") message = body.error.message;
      else if (typeof body?.detail === "string") message = body.detail;
      if (typeof body?.error?.code === "string") code = body.error.code;
    } catch {
      // response wasn't JSON — fall back to statusText
    }

    // Only treat it as an expired session if we actually sent a token —
    // otherwise a failed login attempt would look like one.
    const authFailed = Boolean(authToken) && (res.status === 401 || Boolean(code && AUTH_FAILURE_CODES.has(code)));
    if (authFailed && mayRenew && typeof window !== "undefined") {
      // Another request may already have renewed the token since this one
      // was sent; use that rather than renewing again.
      const current = getStoredToken();
      const renewed = current && current !== authToken ? current : await renewAccessToken();
      if (renewed) return send<T>(path, init, renewed, false);
    }
    if (authFailed) {
      clearAuth();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("ires:unauthorized"));
      }
    }
    throw new ApiError(message, res.status, code);
  }

  if (res.status === 204) return undefined as T;
  if (res.headers.get("Content-Disposition")?.includes("attachment") || /text\/csv|officedocument/.test(res.headers.get("Content-Type") ?? "")) return res.blob() as Promise<T>;
  return res.json() as Promise<T>;
}
