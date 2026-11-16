"use client";

// Stands in for the iRES AI backend routes (analyse, summary, scans,
// drafts, worker status, the Overview roll-up and the tenant's published
// reviews) — see lib/ai/types.ts. None are live yet. Jobs here run on a
// timer so the loading, result and failure states can all be seen: an
// analysis takes about 7 seconds, a scan about 45, and roughly one target
// in seven comes back not_generated.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AiDraft,
  AiFinding,
  AiPendingRollup,
  AiPublishedReview,
  AiScan,
  AiScanPayload,
  AiScanRun,
  AiSummary,
  AiTarget,
  AiWorkerStatus,
} from "@/lib/ai/types";
import { mockDelay } from "@/lib/mocks/helpers";
import { addMockReport } from "@/lib/mocks/reports";

const ANALYSE_MS = 7_000;
const SCAN_MS = 45_000;
// Scans beyond this many wait in the queue.
const MAX_RUNNING = 2;
const TENANT = "Meridian VI";

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const targetKey = (t: AiTarget) => `${t.kind}:${t.id}`;
let jobSeq = 0x8f21c0;
const nextJobId = () => `job_${(jobSeq++).toString(16)}`;

function hash(text: string): number {
  let h = 7;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

const FINDINGS: AiFinding[] = [
  {
    title: "Credential probing against the gateway",
    severity: "high",
    risk_score: 72,
    recommended_fix: "Rate limit the auth route and block the source IP.",
    citations: [{ source: "AbuseIPDB", ref: "45.138.12.32", detail: "confidence 100" }],
  },
  {
    title: "Outbound beacon to known C2 infrastructure",
    severity: "critical",
    risk_score: 91,
    recommended_fix: "Isolate the host and block the destination at the firewall.",
    citations: [{ source: "OpenCTI", ref: "185.220.101.4", detail: "linked to Cobalt Strike team server" }],
  },
  {
    title: "SMBv1 still enabled",
    severity: "medium",
    risk_score: 48,
    recommended_fix: "Disable SMBv1 through group policy and restart the service.",
    citations: [{ source: "CISA KEV", ref: "CVE-2017-0144", detail: "known exploited" }],
  },
  {
    title: "Local admin password reused across workstations",
    severity: "high",
    risk_score: 66,
    recommended_fix: "Roll out LAPS so each machine gets its own rotated password.",
    citations: [],
  },
];

const SUMMARIES = [
  "Repeated 4xx from a single source IP consistent with token probing.",
  "Periodic outbound connections at fixed intervals, consistent with command-and-control beaconing.",
  "Lateral movement attempts over SMB from one workstation to the domain controller.",
  "Burst of failed logons followed by one success from an unfamiliar location.",
];

function buildSummary(target: AiTarget, tier: "analyse" | "scan", jobId: string, asset?: string): AiSummary {
  const h = hash(targetKey(target));
  if (h % 7 === 0) {
    return { job_id: jobId, status: "not_generated", tier, summary: "", findings: [], generated_at: new Date().toISOString(), asset };
  }
  const findings = [FINDINGS[h % FINDINGS.length], FINDINGS[(h >>> 3) % FINDINGS.length]].filter(
    (f, i, all) => all.indexOf(f) === i
  );
  const lead = SUMMARIES[h % SUMMARIES.length];
  return {
    job_id: jobId,
    status: "pending_review",
    tier,
    summary: tier === "scan" ? `${lead} A non-destructive scan of ${asset ?? "the asset"} confirmed the exposure.` : lead,
    findings,
    generated_at: new Date().toISOString(),
    asset,
  };
}

// In-memory state for this page load, like every other lib/mocks module.
const summaries = new Map<string, AiSummary>();
const runningAnalyses = new Map<string, { job_id: string; started: number; tier: "analyse" | "scan"; asset?: string }>();

const now = Date.now();
let scans: AiScan[] = [
  {
    job_id: "job_9a77d2",
    type: "scan",
    name: "Meridian VI weekly external",
    assets: ["MER-VI-WS04", "MER-VI-DC01"],
    run: { mode: "recurring", cadence: "weekly", time: "02:00", day: "sun" },
    status: "scheduled",
    progress: 0,
    created_at: new Date(now - 3 * 86_400_000).toISOString(),
    created_by: "admin@iresorg.com",
    started_at: null,
    finished_at: null,
    next_run_at: nextRunAt({ mode: "recurring", cadence: "weekly", time: "02:00", day: "sun" }),
    target: null,
  },
  {
    job_id: "job_7c10ab",
    type: "investigate",
    name: "File server lateral movement sweep",
    assets: ["FILESRV-01"],
    run: { mode: "now" },
    status: "running",
    progress: 0,
    created_at: new Date(now - 20_000).toISOString(),
    created_by: "tier2@iresorg.com",
    started_at: new Date(now - 20_000).toISOString(),
    finished_at: null,
    next_run_at: null,
    target: null,
  },
  {
    job_id: "job_51e0f3",
    type: "scan",
    name: "Front desk quarterly check",
    assets: ["FRONT-DESK-PC"],
    run: { mode: "once", at: new Date(now + 2 * 86_400_000).toISOString() },
    status: "paused",
    progress: 0,
    created_at: new Date(now - 86_400_000).toISOString(),
    created_by: "admin@iresorg.com",
    started_at: null,
    finished_at: null,
    next_run_at: new Date(now + 2 * 86_400_000).toISOString(),
    target: null,
  },
];

let drafts: AiDraft[] = [
  {
    id: "draft-1",
    target: { kind: "case", id: "c-enriched" },
    tenant_name: TENANT,
    title: "Blocked connection to a malicious IP",
    body: "We identified and blocked an outbound connection from one of your workstations to a known malicious IP. The workstation has been isolated. We recommend resetting credentials for anyone who recently signed in to that machine.",
    status: "pending_review",
    created_at: new Date(now - 10 * 60_000).toISOString(),
    created_by: "tier1@iresorg.com",
    reviewed_by: null,
    reviewed_at: null,
    deny_reason: null,
    published_at: null,
    report_id: null,
  },
  {
    id: "draft-2",
    target: { kind: "alert", id: "a-placeholder" },
    tenant_name: TENANT,
    title: "Failed sign-in pattern",
    body: "A failed login attempt pattern was observed from [HOST_1] against [HOST_1]. No further action is required.",
    status: "pending_review",
    created_at: new Date(now - 25 * 60_000).toISOString(),
    created_by: "tier1@iresorg.com",
    reviewed_by: null,
    reviewed_at: null,
    deny_reason: null,
    published_at: null,
    report_id: null,
  },
  {
    id: "draft-3",
    target: { kind: "case", id: "c-old" },
    tenant_name: TENANT,
    title: "Phishing email removed from mailboxes",
    body: "A phishing email reached three of your staff. We removed it from every mailbox and blocked the sender. No one entered their password.",
    status: "approved",
    created_at: new Date(now - 2 * 86_400_000).toISOString(),
    created_by: "tier1@iresorg.com",
    reviewed_by: "tier2@iresorg.com",
    reviewed_at: new Date(now - 2 * 86_400_000 + 3_600_000).toISOString(),
    deny_reason: null,
    published_at: new Date(now - 2 * 86_400_000 + 3_600_000).toISOString(),
    report_id: null,
  },
];

// A redaction placeholder that survived into a draft can't go to a tenant.
export function hasPlaceholderDefect(body: string): boolean {
  return /\[[A-Z]+_\d+\]/.test(body);
}

function nextRunAt(run: AiScanRun): string | null {
  if (run.mode === "now") return null;
  if (run.mode === "once") return run.at;
  const [hh, mm] = run.time.split(":").map(Number);
  const next = new Date();
  next.setHours(hh, mm, 0, 0);
  if (run.cadence === "weekly" && typeof run.day === "string") {
    const delta = (WEEKDAYS.indexOf(run.day) - next.getDay() + 7) % 7;
    next.setDate(next.getDate() + delta);
  } else if (run.cadence === "monthly" && typeof run.day === "number") {
    next.setDate(run.day);
  }
  if (next.getTime() <= Date.now()) {
    if (run.cadence === "daily") next.setDate(next.getDate() + 1);
    else if (run.cadence === "weekly") next.setDate(next.getDate() + 7);
    else if (run.cadence === "monthly") next.setMonth(next.getMonth() + 1);
    else if (run.cadence === "custom") next.setDate(next.getDate() + run.every_days);
  }
  return next.toISOString();
}

// Advances every timed job to where it would be now.
function tick() {
  const t = Date.now();
  for (const [key, run] of runningAnalyses) {
    if (t - run.started >= (run.tier === "scan" ? SCAN_MS : ANALYSE_MS)) {
      const split = key.indexOf(":");
      const kind = key.slice(0, split) as AiTarget["kind"];
      const id = key.slice(split + 1);
      summaries.set(key, buildSummary({ kind, id }, run.tier, run.job_id, run.asset));
      runningAnalyses.delete(key);
    }
  }
  scans = scans.map((s) => {
    if (s.status !== "running" || !s.started_at) return s;
    const progress = Math.min(100, Math.round(((t - Date.parse(s.started_at)) / SCAN_MS) * 100));
    if (progress < 100) return { ...s, progress };
    const done = { ...s, progress: 100, finished_at: new Date(t).toISOString() };
    if (s.run.mode === "recurring") return { ...done, status: "scheduled", next_run_at: nextRunAt(s.run) };
    return { ...done, status: "completed" };
  });
  let running = scans.filter((s) => s.status === "running").length;
  scans = scans.map((s) => {
    if (s.status !== "queued" || running >= MAX_RUNNING) return s;
    running += 1;
    return { ...s, status: "running", started_at: new Date(t).toISOString(), progress: 0 };
  });
}

function summaryFor(target: AiTarget, thresholdCrossed: boolean): AiSummary | null {
  tick();
  const key = targetKey(target);
  const run = runningAnalyses.get(key);
  if (run) {
    return { job_id: run.job_id, status: "running", tier: run.tier, summary: "", findings: [], generated_at: null, started_at: new Date(run.started).toISOString(), asset: run.asset };
  }
  // Over the threshold, the pipeline has already analysed it.
  if (!summaries.has(key) && thresholdCrossed) {
    const auto = buildSummary(target, "analyse", nextJobId());
    summaries.set(key, { ...auto, generated_at: new Date(Date.now() - 12 * 60_000).toISOString() });
  }
  return summaries.get(key) ?? null;
}

function startAnalysis(target: AiTarget, tier: "analyse" | "scan", asset?: string) {
  const job_id = nextJobId();
  runningAnalyses.set(targetKey(target), { job_id, started: Date.now(), tier, asset });
  return job_id;
}

function queueOrRun(payload: AiScanPayload, createdBy: string, target: AiTarget | null): AiScan {
  tick();
  const running = scans.filter((s) => s.status === "running").length;
  const startNow = payload.run.mode === "now";
  const status = startNow ? (running < MAX_RUNNING ? "running" : "queued") : "scheduled";
  const scan: AiScan = {
    ...payload,
    job_id: nextJobId(),
    status,
    progress: 0,
    created_at: new Date().toISOString(),
    created_by: createdBy,
    started_at: status === "running" ? new Date().toISOString() : null,
    finished_at: null,
    next_run_at: nextRunAt(payload.run),
    target,
  };
  scans = [scan, ...scans];
  return scan;
}

// Re-reads every 1.5s while anything is in flight.
const whileBusy = (busy: boolean) => (busy ? 1500 : false);

export const aiKeys = {
  all: ["mock", "ai"] as const,
  summary: (t: AiTarget) => ["mock", "ai", "summary", t.kind, t.id] as const,
  scans: ["mock", "ai", "scans"] as const,
  drafts: ["mock", "ai", "drafts"] as const,
  worker: ["mock", "ai", "worker"] as const,
  rollup: ["mock", "ai", "rollup"] as const,
  published: ["mock", "ai", "published"] as const,
};

export function useMockAiSummaryQuery(target: AiTarget, thresholdCrossed: boolean) {
  return useQuery({
    queryKey: aiKeys.summary(target),
    queryFn: () => mockDelay(summaryFor(target, thresholdCrossed)),
    refetchInterval: (q) => whileBusy(q.state.data?.status === "running"),
  });
}

export function useMockAnalyseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (target: AiTarget) => {
      const job_id = startAnalysis(target, "analyse");
      return mockDelay({ job_id, status: "queued" as const }, 250);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.all }),
  });
}

// A scan from an alert or case panel: also listed on the iRES AI page.
export function useMockScanTargetMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ target, asset, label, createdBy }: { target: AiTarget; asset: string; label: string; createdBy: string }) => {
      const scan = queueOrRun({ type: "scan", name: `Scan for ${label}`, assets: [asset], run: { mode: "now" } }, createdBy, target);
      startAnalysis(target, "scan", asset);
      return mockDelay({ job_id: scan.job_id, status: "queued" as const }, 250);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.all }),
  });
}

export function useMockScansQuery() {
  return useQuery({
    queryKey: aiKeys.scans,
    queryFn: () => {
      tick();
      return mockDelay([...scans]);
    },
    refetchInterval: (q) => whileBusy(Boolean(q.state.data?.some((s) => s.status === "running" || s.status === "queued"))),
  });
}

export function useMockCreateScanMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ payload, createdBy }: { payload: AiScanPayload; createdBy: string }) => {
      const scan = queueOrRun(payload, createdBy, null);
      return mockDelay({ job_id: scan.job_id, status: scan.status === "scheduled" ? ("scheduled" as const) : ("queued" as const) });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.all }),
  });
}

export type ScanControl = "pause" | "continue" | "cancel" | "delete";

export function useMockScanControlMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ jobId, action }: { jobId: string; action: ScanControl }) => {
      tick();
      if (action === "delete") {
        scans = scans.filter((s) => s.job_id !== jobId);
      } else {
        scans = scans.map((s) => {
          if (s.job_id !== jobId) return s;
          if (action === "pause" && s.status === "scheduled") return { ...s, status: "paused" };
          if (action === "continue" && s.status === "paused") return { ...s, status: "scheduled", next_run_at: nextRunAt(s.run) };
          if (action === "cancel" && (s.status === "running" || s.status === "queued")) {
            return { ...s, status: "cancelled", finished_at: new Date().toISOString() };
          }
          throw new Error(`Can't ${action} a ${s.status} scan.`);
        });
      }
      return mockDelay(null, 250);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.all }),
  });
}

// Only scans that haven't started can be edited.
export function useMockUpdateScanMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ jobId, payload }: { jobId: string; payload: AiScanPayload }) => {
      scans = scans.map((s) => {
        if (s.job_id !== jobId) return s;
        if (!["scheduled", "paused", "queued"].includes(s.status)) throw new Error(`A ${s.status} scan can't be edited.`);
        const status = payload.run.mode === "now" ? "queued" : s.status === "queued" ? "scheduled" : s.status;
        return { ...s, ...payload, status, next_run_at: nextRunAt(payload.run) };
      });
      tick();
      return mockDelay(null, 250);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.all }),
  });
}

export function useMockWorkerQuery() {
  return useQuery({
    queryKey: aiKeys.worker,
    queryFn: (): Promise<AiWorkerStatus> => {
      tick();
      const running = scans.filter((s) => s.status === "running");
      const queued = scans.filter((s) => s.status === "queued").length;
      return mockDelay({
        state: running.length >= MAX_RUNNING ? "busy" : "online",
        running: running.length + runningAnalyses.size,
        queued,
        running_names: running.map((s) => s.name),
      });
    },
    refetchInterval: 3000,
  });
}

export function useMockDraftsQuery() {
  return useQuery({ queryKey: aiKeys.drafts, queryFn: () => mockDelay([...drafts]) });
}

// Generate report: sends the summary to the iRES AI page as a draft.
export function useMockGenerateDraftMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ target, title, summary, createdBy }: { target: AiTarget; title: string; summary: AiSummary; createdBy: string }) => {
      const fixes = summary.findings.map((f) => `- ${f.title}: ${f.recommended_fix}`).join("\n");
      const draft: AiDraft = {
        id: `draft-${drafts.length + 1}-${Date.now().toString(36)}`,
        target,
        tenant_name: TENANT,
        title,
        body: fixes ? `${summary.summary}\n\nWhat we recommend:\n${fixes}` : summary.summary,
        status: "pending_review",
        created_at: new Date().toISOString(),
        created_by: createdBy,
        reviewed_by: null,
        reviewed_at: null,
        deny_reason: null,
        published_at: null,
        report_id: null,
      };
      drafts = [draft, ...drafts];
      return mockDelay(draft, 600);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.all }),
  });
}

export function draftForTarget(list: AiDraft[] | undefined, target: AiTarget): AiDraft | undefined {
  return list?.find((d) => d.target.kind === target.kind && d.target.id === target.id && d.status !== "denied");
}

type DraftAction =
  | { action: "edit"; title: string; body: string }
  | { action: "approve"; reviewer: string; title: string; body: string }
  | { action: "deny"; reviewer: string; reason: string };

export function useMockDraftActionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...change }: { id: string } & DraftAction) => {
      const at = new Date().toISOString();
      drafts = drafts.map((d) => {
        if (d.id !== id) return d;
        if (d.status !== "pending_review") throw new Error("This draft has already been reviewed.");
        if (change.action === "edit") return { ...d, title: change.title, body: change.body };
        if (change.action === "approve") {
          if (hasPlaceholderDefect(change.body)) throw new Error("A redaction placeholder is still in the text.");
          return { ...d, title: change.title, body: change.body, status: "approved", reviewed_by: change.reviewer, reviewed_at: at, published_at: at };
        }
        return { ...d, status: "denied", reviewed_by: change.reviewer, reviewed_at: at, deny_reason: change.reason };
      });
      return mockDelay(drafts.find((d) => d.id === id)!);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.all }),
  });
}

// From a published draft's detail: lands on the Reports page.
export function useMockCreateReportFromDraftMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, createdBy }: { id: string; createdBy: string }) => {
      const draft = drafts.find((d) => d.id === id);
      if (!draft || draft.status !== "approved") throw new Error("Only a published draft can become a report.");
      const report = addMockReport({ tenant_name: draft.tenant_name, type: "ires_ai", period: draft.title, generated_by: createdBy, body: draft.body });
      drafts = drafts.map((d) => (d.id === id ? { ...d, report_id: report.id } : d));
      return mockDelay(report);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["mock", "reports"] });
    },
  });
}

export function useMockAiRollupQuery() {
  return useQuery({
    queryKey: aiKeys.rollup,
    queryFn: (): Promise<AiPendingRollup> => {
      tick();
      const analyses_done = [...summaries.values()].filter((s) => s.status === "pending_review" && s.tier === "analyse").length;
      const scans_ready = scans.filter((s) => s.status === "completed").length;
      const drafts_pending = drafts.filter((d) => d.status === "pending_review").length;
      return mockDelay({ analyses_done, scans_ready, drafts_pending, total: analyses_done + scans_ready + drafts_pending });
    },
    refetchInterval: 10_000,
  });
}

// The tenant's portal iRES AI page: approved drafts only.
export function useMockPublishedReviewsQuery() {
  return useQuery({
    queryKey: aiKeys.published,
    queryFn: (): Promise<AiPublishedReview[]> =>
      mockDelay(
        drafts
          .filter((d) => d.status === "approved" && d.published_at)
          .map((d) => ({ id: d.id, title: d.title, body: d.body, published_at: d.published_at! }))
      ),
  });
}
