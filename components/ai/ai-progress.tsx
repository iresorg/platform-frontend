"use client";

import { Check, Loader2 } from "lucide-react";
import { useNow } from "@/hooks/use-now";
import { cn } from "cn";

// Roughly how long each kind of job takes, only to pace the steps. The bar
// holds at 95% until the job actually finishes.
const EXPECTED_MS = { analyse: 7_000, scan: 45_000, investigate: 60_000, report: 3_000 };

const STEPS = {
  analyse: ["Gathering the related alerts", "Checking threat intelligence", "Reasoning over the evidence", "Writing the summary"],
  scan: ["Connecting to the asset", "Running non-destructive checks", "Matching results to known vulnerabilities", "Writing the summary"],
  investigate: ["Collecting activity on the assets", "Tracing connections between events", "Checking threat intelligence", "Writing the findings"],
  report: ["Formatting the summary", "Sending the draft for approval"],
};

export type AiProgressKind = keyof typeof STEPS;

// The loading view every iRES AI action shows instead of a blank wait.
export function AiProgress({ kind, startedAt, subject }: { kind: AiProgressKind; startedAt?: string | null; subject?: string }) {
  const now = useNow(500);
  const started = startedAt ? Date.parse(startedAt) : now.getTime();
  const fraction = Math.min(0.95, Math.max(0.03, (now.getTime() - started) / EXPECTED_MS[kind]));
  const steps = STEPS[kind];
  const active = Math.min(steps.length - 1, Math.floor(fraction * steps.length));

  return (
    <div className="flex flex-col gap-3" role="status" aria-live="polite">
      <p className="text-sm font-medium">
        iRES AI is {kind === "scan" ? "scanning" : kind === "investigate" ? "investigating" : kind === "report" ? "preparing the draft" : "analysing"}
        {subject ? ` ${subject}` : ""}&hellip;
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div
          className="h-full rounded-full bg-ocean transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${Math.round(fraction * 100)}%` }}
        />
      </div>
      <ol className="flex flex-col gap-1.5">
        {steps.map((step, i) => (
          <li
            key={step}
            className={cn(
              "flex items-center gap-2 text-sm",
              i < active ? "text-muted-foreground" : i === active ? "font-medium text-foreground" : "text-muted-foreground/60"
            )}
          >
            {i < active ? (
              <Check className="size-3.5 shrink-0 text-tone-green-fg" aria-hidden="true" />
            ) : i === active ? (
              <Loader2 className="size-3.5 shrink-0 animate-spin text-ocean motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <span className="size-3.5 shrink-0 rounded-full border border-border" aria-hidden="true" />
            )}
            {step}
          </li>
        ))}
      </ol>
    </div>
  );
}
