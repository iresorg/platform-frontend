// Shapes for the real backend's Alerts/Incidents API (api/v1/alerts/...).
// Alert status is one of NEW, ACKNOWLEDGED, IN_PROGRESS, RESOLVED,
// DISMISSED (from GET /alerts/stats/) but stays `string` so an unexpected
// value renders instead of breaking.
import type { AnalysisJob } from "@/lib/ai/types";
import type { IncidentSeverity } from "@/lib/incidents/types";

export interface Alert {
  id: string;
  external_id: string;
  rule_id: string;
  rule_level: number;
  rule_description: string;
  rule_groups: string[] | null;
  agent_id: string;
  agent_name: string;
  agent_ip: string;
  status: string;
  detected_at: string;
  created_at: string;
  // Added to the backend 2026-10-17. Not confirmed live with a populated
  // value yet (no alert seen so far has one) — schema types it as a
  // plain, non-nullable string, so "" is treated as "not linked."
  case_id: string;
}

export type JsonObject = { [key: string]: unknown };

// Shape confirmed against a real Wazuh alert. threat_context and
// raw_payload are free-form objects (their keys vary by rule/decoder), so
// they stay open-ended; lib/alerts/raw-payload.ts extracts the fields the
// UI cares about defensively. Empty triage fields come back as "" (not
// null) until an alert is triaged.
export interface AlertDetail extends Alert {
  threat_context: JsonObject | null;
  raw_payload: JsonObject | null;
  triage_notes: string | null;
  triaged_by_email: string | null;
  triaged_at: string | null;
  updated_at: string;
  // Latest iRES AI job (sent with X-Tenant-ID); null when there's none.
  ai_analysis?: AnalysisJob | null;
}

export interface AlertStats {
  total_alerts: number;
  last_24h_count: number;
  severity_distribution: Record<string, number>;
  status_distribution: Record<string, number>;
}

// Canonical Incident shapes live in lib/incidents/types.ts (confirmed
// against the full /api/v1/incidents/ spec) — re-exported here since
// escalating an alert (below) returns one.
export type { Incident, IncidentNote, IncidentSeverity } from "@/lib/incidents/types";

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface TriagePayload {
  status: string;
  notes: string;
}

export interface EscalatePayload {
  title: string;
  severity: IncidentSeverity;
  description: string;
}

export interface AlertFilters {
  status?: string;
  page?: number;
}
