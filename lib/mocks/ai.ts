"use client";

// Stands in for the iRES AI scan routes from the 2 Nov doc — scans, Create
// scan, Investigate and worker status — which have no backend yet (404 as
// of 23 Nov). Analysis and drafts are live: see lib/ai/. Scans run on a
// timer here (about 45 seconds) so the progress and controls can be seen.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AiScan, AiScanPayload, AiScanRun, AiWorkerStatus } from "@/lib/ai/types";
import { mockDelay } from "@/lib/mocks/helpers";

const SCAN_MS = 45_000;
// Scans beyond this many wait in the queue.
const MAX_RUNNING = 2;
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

let jobSeq = 0x9a77d2;
const nextJobId = () => `job_${(jobSeq++).toString(16)}`;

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
  },
];

// Advances every running scan to where it would be now.
function tick() {
  const t = Date.now();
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

export const mockScanKeys = {
  all: ["mock", "ai-scans"] as const,
  scans: ["mock", "ai-scans", "list"] as const,
  worker: ["mock", "ai-scans", "worker"] as const,
};

export function useMockScansQuery() {
  return useQuery({
    queryKey: mockScanKeys.scans,
    queryFn: () => {
      tick();
      return mockDelay([...scans]);
    },
    refetchInterval: (q) => (q.state.data?.some((s) => s.status === "running" || s.status === "queued") ? 1500 : false),
  });
}

export function useMockCreateScanMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ payload, createdBy }: { payload: AiScanPayload; createdBy: string }) => {
      tick();
      const running = scans.filter((s) => s.status === "running").length;
      const status = payload.run.mode === "now" ? (running < MAX_RUNNING ? "running" : "queued") : "scheduled";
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
      };
      scans = [scan, ...scans];
      return mockDelay({ job_id: scan.job_id, status: status === "scheduled" ? ("scheduled" as const) : ("queued" as const) });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: mockScanKeys.all }),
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: mockScanKeys.all }),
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: mockScanKeys.all }),
  });
}

export function useMockWorkerQuery() {
  return useQuery({
    queryKey: mockScanKeys.worker,
    queryFn: (): Promise<AiWorkerStatus> => {
      tick();
      const running = scans.filter((s) => s.status === "running");
      return mockDelay({
        state: running.length >= MAX_RUNNING ? "busy" : "online",
        running: running.length,
        queued: scans.filter((s) => s.status === "queued").length,
        running_names: running.map((s) => s.name),
      });
    },
    refetchInterval: 3000,
  });
}
