"use client";

import { useState } from "react";
import { Pause, Pencil, Play, Radar, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ColorBadge, type BadgeTone } from "@/components/ui/color-badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { AiScan, AiScanRun, AiScanStatus } from "@/lib/ai/types";
import { useMockScanControlMutation, useMockScansQuery, type ScanControl } from "@/lib/mocks/ai";
import { cn } from "cn";

const STATUS: Record<AiScanStatus, { label: string; tone: BadgeTone }> = {
  running: { label: "Running", tone: "blue" },
  queued: { label: "Queued", tone: "amber" },
  scheduled: { label: "Scheduled", tone: "slate" },
  paused: { label: "Paused", tone: "orange" },
  completed: { label: "Completed", tone: "emerald" },
  cancelled: { label: "Cancelled", tone: "slate" },
  failed: { label: "Failed", tone: "red" },
};

const GROUPS = [
  { id: "active", label: "Ongoing", statuses: ["running", "queued"] },
  { id: "scheduled", label: "Scheduled", statuses: ["scheduled", "paused"] },
  { id: "done", label: "History", statuses: ["completed", "cancelled", "failed"] },
] as const;

const DAY_NAMES: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

function describeRun(run: AiScanRun): string {
  if (run.mode === "now") return "Run once, straight away";
  if (run.mode === "once") return `Once, ${new Date(run.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`;
  if ("every_days" in run) return `Every ${run.every_days} days at ${run.time}`;
  if (run.cadence === "daily") return `Daily at ${run.time}`;
  if (run.cadence === "weekly") return `Weekly on ${DAY_NAMES[String(run.day)] ?? run.day} at ${run.time}`;
  return `Monthly on day ${run.day} at ${run.time}`;
}

function ScanRow({ scan, onEdit }: { scan: AiScan; onEdit: (scan: AiScan) => void }) {
  const control = useMockScanControlMutation();
  const s = STATUS[scan.status];

  function act(action: ScanControl, done: string) {
    control.mutate(
      { jobId: scan.job_id, action },
      {
        onSuccess: () => toast.success(done),
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't update the scan."),
      }
    );
  }

  const editable = scan.status === "scheduled" || scan.status === "paused" || scan.status === "queued";
  const name = scan.name;

  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{scan.name}</span>
          <ColorBadge tone={s.tone}>{s.label}</ColorBadge>
          <ColorBadge tone="slate" variant="outline" className="capitalize">{scan.type}</ColorBadge>
        </div>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          <span className="font-mono">{scan.assets.join(", ")}</span> · {describeRun(scan.run)}
          {scan.next_run_at && (scan.status === "scheduled" || scan.status === "paused")
            ? ` · next ${new Date(scan.next_run_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`
            : ""}
        </p>
        {scan.status === "running" && (
          <div className="mt-2 flex items-center gap-2">
            <div
              className="h-1.5 max-w-64 flex-1 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label={`${name} progress`}
              aria-valuenow={scan.progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="h-full rounded-full bg-ocean transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${scan.progress}%` }} />
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">{scan.progress}%</span>
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-1.5">
        {editable && (
          <Button size="sm" variant="ghost" onClick={() => onEdit(scan)} aria-label={`Edit ${name}`}>
            <Pencil aria-hidden="true" /> Edit
          </Button>
        )}
        {scan.status === "scheduled" && (
          <Button size="sm" variant="ghost" disabled={control.isPending} onClick={() => act("pause", `${name} paused.`)}>
            <Pause aria-hidden="true" /> Pause
          </Button>
        )}
        {scan.status === "paused" && (
          <Button size="sm" variant="ghost" disabled={control.isPending} onClick={() => act("continue", `${name} rescheduled.`)}>
            <Play aria-hidden="true" /> Continue
          </Button>
        )}
        {(scan.status === "running" || scan.status === "queued") && (
          <Button size="sm" variant="ghost" disabled={control.isPending} onClick={() => act("cancel", `${name} cancelled.`)}>
            <X aria-hidden="true" /> Cancel
          </Button>
        )}
        {scan.status !== "running" && scan.status !== "queued" && (
          <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={control.isPending} onClick={() => act("delete", `${name} deleted.`)} aria-label={`Delete ${name}`}>
            <Trash2 aria-hidden="true" /> Delete
          </Button>
        )}
      </div>
    </li>
  );
}

export function ScansSection({ onEdit }: { onEdit: (scan: AiScan) => void }) {
  const { data: scans, isLoading } = useMockScansQuery();
  const [group, setGroup] = useState<(typeof GROUPS)[number]["id"]>("active");
  const current = GROUPS.find((g) => g.id === group)!;
  const rows = scans?.filter((s) => (current.statuses as readonly string[]).includes(s.status));

  return (
    <section className="flex flex-col gap-3" aria-labelledby="scans-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="scans-heading" className="font-heading font-bold">Scans</h2>
        <div role="tablist" aria-label="Scan status" className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5">
          {GROUPS.map((g) => {
            const count = scans?.filter((s) => (g.statuses as readonly string[]).includes(s.status)).length ?? 0;
            return (
              <button
                key={g.id}
                role="tab"
                type="button"
                aria-selected={group === g.id}
                onClick={() => setGroup(g.id)}
                className={cn(
                  "cursor-pointer rounded-md px-3 py-1 text-sm font-medium transition-colors",
                  group === g.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {g.label} <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="rounded-xl border border-border bg-card shadow-sm">
        {isLoading ? (
          <div className="flex flex-col gap-2 p-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : rows?.length ? (
          <ul className="divide-y divide-border">
            {rows.map((s) => <ScanRow key={s.job_id} scan={s} onEdit={onEdit} />)}
          </ul>
        ) : (
          <p className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-muted-foreground">
            <Radar className="size-4" aria-hidden="true" />
            {group === "active" ? "Nothing running or queued." : group === "scheduled" ? "No scheduled scans." : "No finished scans yet."}
          </p>
        )}
      </div>
    </section>
  );
}
