"use client";

import { Cpu, ListOrdered, Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useMockWorkerQuery } from "@/lib/mocks/ai";
import { cn } from "cn";

const STATE = {
  online: { label: "Online", dot: "bg-tone-green-fg" },
  busy: { label: "Busy", dot: "bg-amber-brand" },
  offline: { label: "Offline", dot: "bg-destructive" },
};

// The iRES AI page's overview strip: the worker's live state, what it's
// running and what's waiting.
export function WorkerStrip() {
  const { data: worker, isLoading } = useMockWorkerQuery();
  if (isLoading || !worker) return <Skeleton className="h-20 w-full rounded-xl" />;
  const state = STATE[worker.state];

  return (
    <section aria-label="iRES AI worker" className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border shadow-sm sm:grid-cols-3">
      <div className="flex items-center gap-3 bg-card px-5 py-4">
        <Cpu className="size-5 text-muted-foreground" aria-hidden="true" />
        <div>
          <p className="text-xs text-muted-foreground">Worker</p>
          <p className="flex items-center gap-2 font-medium">
            <span className={cn("size-2 rounded-full", state.dot, worker.state !== "offline" && "animate-pulse motion-reduce:animate-none")} aria-hidden="true" />
            {state.label}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-3 bg-card px-5 py-4">
        <Loader2 className={cn("size-5 text-muted-foreground", worker.running > 0 && "animate-spin text-ocean motion-reduce:animate-none")} aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Running</p>
          <p className="font-medium tabular-nums">{worker.running}</p>
          {worker.running_names.length > 0 && (
            <p className="truncate text-xs text-muted-foreground">{worker.running_names.join(", ")}</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3 bg-card px-5 py-4">
        <ListOrdered className="size-5 text-muted-foreground" aria-hidden="true" />
        <div>
          <p className="text-xs text-muted-foreground">Queued</p>
          <p className="font-medium tabular-nums">{worker.queued}</p>
        </div>
      </div>
    </section>
  );
}
