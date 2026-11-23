// iRES AI analysis — live as of 23 Nov 2026 (see the "AI analysis frontend
// integration" doc). Every route takes X-Tenant-ID; analyse also takes an
// Idempotency-Key. Scans, worker status and Investigate from the earlier
// 2 Nov doc have no backend yet; their shapes are at the bottom and
// lib/mocks/ai.ts serves them.

export type AnalysisSubjectType = "alert" | "case";

export type AnalysisStatus =
  | "queued"
  | "running"
  | "pending_review"
  | "approved"
  | "denied"
  | "not_generated"
  | "cap_reached"
  | "cancelled"
  | "expired"
  | "failed";

// Statuses while the job is still being worked: poll only during these.
export const ANALYSIS_ACTIVE: AnalysisStatus[] = ["queued", "running"];

export interface AnalysisJob {
  id: string;
  subject_type: AnalysisSubjectType;
  subject_id: string;
  status: AnalysisStatus;
  summary: string;
  failure_code: string;
  created_at: string;
  updated_at: string;
}

// A pending_review job, as the draft queue lists it.
export interface AnalysisDraft extends AnalysisJob {
  revision: number;
  decided_at: string | null;
}

export interface AnalysisDraftDetail extends AnalysisDraft {
  // What the AI first wrote; summary is the editable copy. The spec leaves
  // its shape open, the integration doc reads .summary from it.
  original_draft: { summary?: string } | null;
  // Case drafts only: the portal case's guidance today, and its revision.
  current_guidance: string | null;
  guidance_revision: number | null;
  published_guidance?: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ApproveDraftPayload {
  revision: number;
  // Case drafts: the full replacement guidance for the portal case.
  guidance_revision?: number;
  customer_guidance?: string;
}

// Limits from the doc, for summary and customer_guidance alike.
export const AI_TEXT_MAX = 8000;

// --- Not live yet (2 Nov doc): served by lib/mocks/ai.ts ---

export type AiScanType = "scan" | "investigate";
export type AiScanCadence = "daily" | "weekly" | "monthly" | "custom";
export type AiWeekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export type AiScanRun =
  | { mode: "now" }
  | { mode: "once"; at: string }
  | { mode: "recurring"; cadence: Exclude<AiScanCadence, "custom">; time: string; day?: AiWeekday | number }
  | { mode: "recurring"; cadence: "custom"; time: string; every_days: number };

export interface AiScanPayload {
  type: AiScanType;
  name: string;
  assets: string[];
  run: AiScanRun;
}

export type AiScanStatus = "running" | "queued" | "scheduled" | "paused" | "completed" | "cancelled" | "failed";

export interface AiScan extends AiScanPayload {
  job_id: string;
  status: AiScanStatus;
  progress: number;
  created_at: string;
  created_by: string;
  started_at: string | null;
  finished_at: string | null;
  next_run_at: string | null;
}

export interface AiWorkerStatus {
  state: "online" | "busy" | "offline";
  running: number;
  queued: number;
  running_names: string[];
}
