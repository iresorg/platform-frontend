"use client";

import Link from "next/link";
import { AlertTriangle, FileText, Radar, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { AiProgress } from "@/components/ai/ai-progress";
import { AiSummaryView } from "@/components/ai/ai-summary-view";
import { MockDataBanner } from "@/components/shared/mock-data-banner";
import { Button } from "@/components/ui/button";
import { ColorBadge } from "@/components/ui/color-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useCan } from "@/hooks/use-can";
import type { AiTarget } from "@/lib/ai/types";
import {
  draftForTarget,
  useMockAiSummaryQuery,
  useMockAnalyseMutation,
  useMockDraftsQuery,
  useMockGenerateDraftMutation,
  useMockScanTargetMutation,
} from "@/lib/mocks/ai";

function formatDateTime(iso: string | null | undefined) {
  return iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";
}

// The iRES AI lifecycle for one alert or case. Over its risk threshold the
// summary is already there; otherwise it offers Analyse (and, on a case,
// Scan). A summary can be sent to the iRES AI page as a report draft.
// Investigate lives only on the iRES AI page.
export function AiAnalysisPanel({
  target,
  thresholdCrossed,
  asset,
  label,
  allowScan,
}: {
  target: AiTarget;
  thresholdCrossed: boolean;
  // The asset a scan would check: the alert's or case's agent.
  asset?: string;
  // Names the alert or case in messages and the draft title.
  label: string;
  allowScan: boolean;
}) {
  const { user } = useAuth();
  const can = useCan();
  const { data: summary, isLoading } = useMockAiSummaryQuery(target, thresholdCrossed);
  const { data: drafts } = useMockDraftsQuery();
  const analyse = useMockAnalyseMutation();
  const scan = useMockScanTargetMutation();
  const generate = useMockGenerateDraftMutation();
  const draft = draftForTarget(drafts, target);
  const noun = target.kind === "case" ? "case" : "alert";
  const canAct = can("ai.view");

  function runAnalyse() {
    analyse.mutate(target, { onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't start the analysis.") });
  }

  function runScan() {
    if (!asset || !user) return;
    scan.mutate(
      { target, asset, label, createdBy: user.email },
      {
        onSuccess: () => toast.success(`Scan of ${asset} started.`),
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't start the scan."),
      }
    );
  }

  async function sendDraft() {
    if (!summary || !user) return;
    try {
      await generate.mutateAsync({ target, title: label, summary, createdBy: user.email });
      toast.success("Report draft sent to iRES AI for approval. Nothing has gone to the tenant.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't create the report draft.");
    }
  }

  let body: React.ReactNode;
  if (isLoading) {
    body = (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    );
  } else if (generate.isPending) {
    body = <AiProgress kind="report" />;
  } else if (!summary) {
    body = (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          No iRES AI analysis yet. This {noun} is under the risk threshold, so it wasn&rsquo;t analysed automatically.
        </p>
        {canAct && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={runAnalyse} disabled={analyse.isPending}>
              <Sparkles aria-hidden="true" />
              {allowScan ? "Analyse" : "Analyse with iRES AI"}
            </Button>
            {allowScan && (
              <Button size="sm" variant="outline" onClick={runScan} disabled={!asset || scan.isPending}>
                <Radar aria-hidden="true" />
                Scan
              </Button>
            )}
          </div>
        )}
        {allowScan && (
          <p className="text-xs text-muted-foreground">
            Analyse reasons over the {target.kind === "case" ? "case's alerts" : "alert"} without touching the asset. Scan runs an
            authorised, non-destructive scan of {asset ?? "the asset"}.
          </p>
        )}
      </div>
    );
  } else if (summary.status === "running" || summary.status === "queued") {
    body = <AiProgress kind={summary.tier} startedAt={summary.started_at} subject={summary.tier === "scan" ? summary.asset : `this ${noun}`} />;
  } else if (summary.status === "not_generated") {
    body = (
      <div className="flex flex-col gap-3">
        <p className="flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          iRES AI couldn&rsquo;t produce an analysis for this {noun}. Nothing here affects how you work it.
        </p>
        {canAct && (
          <Button size="sm" variant="outline" className="w-fit" onClick={runAnalyse} disabled={analyse.isPending}>
            <RotateCcw aria-hidden="true" />
            Try again
          </Button>
        )}
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Triaged {formatDateTime(summary.generated_at)}</span>
          {summary.tier === "scan" && summary.asset && <span>· Scan of {summary.asset}</span>}
          <ColorBadge tone={summary.status === "approved" ? "emerald" : "amber"} variant="outline">
            {summary.status === "approved" ? "Reviewed" : "Not reviewed"}
          </ColorBadge>
        </div>
        <AiSummaryView summary={summary} />
        {canAct &&
          (draft ? (
            <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
              <FileText className="size-4" aria-hidden="true" />
              {draft.status === "approved" ? "Report published to the tenant." : "Report draft is waiting for approval."}
              {can("ai.review") && (
                <Link href={`/ai-review?draft=${draft.id}`} className="font-medium text-primary hover:underline">
                  Open in iRES AI
                </Link>
              )}
            </p>
          ) : (
            <Button size="sm" variant="outline" className="w-fit" onClick={() => void sendDraft()}>
              <FileText aria-hidden="true" />
              Generate report
            </Button>
          ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {body}
      <MockDataBanner endpoint={`/${target.kind === "case" ? "cases" : "alerts"}/:id/ai/summary`} />
    </div>
  );
}
