// iRES AI shapes, from the "iRES AI Vulnerability Analyst — Frontend
// Integration" doc (Draft 1.0, 2 Nov 2026). Only analyse, summary and
// create-scan are spelled out there; the rest (drafts, scan controls,
// worker status, the roll-up) are this app's best reading of the doc's
// screens until the backend document arrives. None of these routes are
// live yet (all 404 as of 15 Nov), so lib/mocks/ai.ts serves them.

// What an alert or a case is analysed as.
export interface AiTarget {
  kind: "case" | "alert";
  id: string;
}

export type AiFindingSeverity = "critical" | "high" | "medium" | "low";

export interface AiCitation {
  source: string;
  ref: string;
  detail: string;
}

export interface AiFinding {
  title: string;
  severity: AiFindingSeverity;
  risk_score: number;
  recommended_fix: string;
  citations: AiCitation[];
}

// POST /api/cases/{case_id}/ai/analyse → 202 { job_id, status: "queued" }
export interface AiJobAccepted {
  job_id: string;
  status: "queued" | "scheduled";
}

// GET /api/cases/{case_id}/ai/summary. "not_generated" is the doc's failure
// state: the AI ran but produced nothing usable.
export type AiSummaryStatus = "queued" | "running" | "pending_review" | "approved" | "not_generated";

export interface AiSummary {
  job_id: string;
  status: AiSummaryStatus;
  tier: "analyse" | "scan";
  summary: string;
  findings: AiFinding[];
  generated_at: string | null;
  // Set while a job runs, for the loading view.
  started_at?: string;
  asset?: string;
}

// A report draft waiting on the iRES AI page. Nothing reaches a tenant
// until it's approved.
export type AiDraftStatus = "pending_review" | "approved" | "denied";

export interface AiDraft {
  id: string;
  target: AiTarget;
  tenant_name: string;
  title: string;
  body: string;
  status: AiDraftStatus;
  created_at: string;
  created_by: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  deny_reason: string | null;
  published_at: string | null;
  // Set once a report is created from the published draft.
  report_id: string | null;
}

export type AiScanType = "scan" | "investigate";
export type AiScanCadence = "daily" | "weekly" | "monthly" | "custom";
export type AiWeekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

// POST /api/ai/scans run options. "now" and "once" are inferred from the
// doc's Run option list; only the recurring shape appears in its example.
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
  // 0–100 while running.
  progress: number;
  created_at: string;
  created_by: string;
  started_at: string | null;
  finished_at: string | null;
  next_run_at: string | null;
  // Set when the scan was started from an alert or case panel.
  target: AiTarget | null;
}

export interface AiWorkerStatus {
  state: "online" | "busy" | "offline";
  running: number;
  queued: number;
  running_names: string[];
}

// The Overview card: one number with a short breakdown.
export interface AiPendingRollup {
  analyses_done: number;
  scans_ready: number;
  drafts_pending: number;
  total: number;
}

// What a tenant sees on its portal iRES AI page.
export interface AiPublishedReview {
  id: string;
  title: string;
  body: string;
  published_at: string;
}
