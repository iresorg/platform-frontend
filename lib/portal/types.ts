// Shapes for the real /portal/* endpoints. The backend does the Golden
// Rule sanitization server-side now (see each schema's own "must not
// contain" doc comment) — nothing here needs a client-side adapter the
// way the old /incidents-derived Case type did.

import type { IncidentStatus } from "@/lib/incidents/types";

// Same enum the analyst side uses (NEW/OPEN/INVESTIGATING/RESOLVED/CLOSED)
// — the portal doesn't get its own status vocabulary, just its own wording
// for these values. See lib/portal/format.ts.
export type PortalCaseStatus = IncidentStatus;

export interface PortalSeverityCount {
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  count: number;
}

// GET /portal/overview. Response schema wasn't documented in the OpenAPI
// spec (no serializer registered) — confirmed live instead.
export interface PortalOverview {
  protection_status: string;
  open_cases: number;
  by_severity: PortalSeverityCount[];
  endpoints: { active: number; total: number };
  last_incident_at: string | null;
}

// GET /portal/cases row shape (CustomerCaseList) — deliberately thin.
export interface PortalCaseListItem {
  id: string;
  title: string;
  summary: string;
  status: PortalCaseStatus;
  customer_guidance: string;
  agent_name: string;
  event_time: string | null;
  created_at: string;
  updated_at: string;
  // Added to the backend 19-20 Oct 2026 (the addendum) — confirmed live.
  // is_test is defensive here: test clients are never supposed to see
  // their own TEST badge (and the client app never renders one), but the
  // field is modeled in case that changes.
  branch_label?: string;
  is_test?: boolean;
}

// A single sanitized timeline entry. The backend types this as a free-form
// object (no fixed schema, and a resolved test case came back with an
// empty timeline), so every field is read defensively rather than assumed
// present under one exact name.
export type PortalTimelineEntry = Record<string, unknown>;

// GET /portal/cases/:id (CustomerCaseDetail).
export interface PortalCaseDetail extends PortalCaseListItem {
  ires_ai_guidance?:import("@/lib/security").Review|null;
  timeline: PortalTimelineEntry[];
  resolved_at: string | null;
  guidance_revision: number;
  acknowledged_at: string | null;
}

// GET /portal/endpoints row (CustomerEndpoint) — a real per-device row,
// unlike the analyst-only aggregate counts on dashboard/endpoints/.
export interface PortalEndpoint {
  id: string;
  name: string;
  ip: string;
  status: string;
  last_seen: string | null;
  open_cases: number;
  // Added to the backend 19-20 Oct 2026 — confirmed live.
  branch_label?: string;
}

export interface PortalAcknowledgeResponse {
  message: string;
  case_id: string;
  acknowledged_at: string;
}

export interface PortalActionItem {
  id: string;
  title: string;
  customer_guidance: string;
  guidance_revision: number;
  acknowledged_at: string | null;
}

export interface PortalAssessment {
  id: string;
  name: string;
  score: number;
  passed: number;
  failed: number;
  not_applicable: number;
  assessed_at: string | null;
}

export interface PortalAssessmentsPage {
  count: number;
  page: number;
  page_size: number;
  results: PortalAssessment[];
}

export type PortalReportType = "monthly" | "executive";

export interface PortalReport {
  report_type: PortalReportType;
  period: string;
  opened: number;
  resolved: number;
  actions_confirmed: number;
  current_status: { status: PortalCaseStatus; count: number }[];
}
