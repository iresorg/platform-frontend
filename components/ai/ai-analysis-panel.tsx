"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ColorBadge, type BadgeTone } from "@/components/ui/color-badge";
import { useCanAct } from "@/hooks/use-can";
import { ApiError } from "@/lib/api-error";
import { useAnalysisJobQuery, useRequestAnalysisMutation } from "@/lib/ai/queries";
import { ANALYSIS_ACTIVE, type AnalysisJob, type AnalysisStatus, type AnalysisSubjectType } from "@/lib/ai/types";

// Why a job stopped without a result, in the analyst's terms.
const END_STATE: Partial<Record<AnalysisStatus, string>> = {
  not_generated: "iRES AI couldn't produce an analysis from this evidence.",
  cap_reached: "The AI usage limit for this client has been reached, so the analysis didn't run.",
  cancelled: "The analysis was cancelled.",
  expired: "The analysis expired before it finished.",
  failed: "The analysis failed.",
};

const OUTCOME: Partial<Record<AnalysisStatus, { label: string; tone: BadgeTone }>> = {
  pending_review: { label: "Waiting for review", tone: "amber" },
  approved: { label: "Approved", tone: "emerald" },
  denied: { label: "Denied", tone: "slate" },
};

function submissionError(err: unknown, noun: string): string {
  if (!(err instanceof ApiError)) return "Couldn't start the analysis.";
  if (err.status === 409 && err.code === "AI_ANALYSIS_ACTIVE") {
    return `This ${noun} already has an analysis running or waiting for review. Showing the latest.`;
  }
  if (err.status === 409) return "That request clashed with another one. Try again.";
  if (err.status === 422) return "This case has no alert evidence iRES AI can analyse.";
  if (err.status === 503 && err.code === "AI_PILOT_DISABLED") {
    return "iRES AI analysis isn't available for this customer. The rest of this page works as usual.";
  }
  if (err.status === 503) return "New analysis is paused for this client right now.";
  return err.message;
}

// The iRES AI section of an alert or case: the latest job from the
// subject's detail, polled while it runs. Reviewing happens on the
// iRES AI page.
export function AiAnalysisPanel({
  subjectType,
  subjectId,
  analysis,
}: {
  subjectType: AnalysisSubjectType;
  subjectId: string;
  // ai_analysis from the alert or case detail.
  analysis: AnalysisJob | null | undefined;
}) {
  const canAct = useCanAct();
  const request = useRequestAnalysisMutation();
  const [submitted, setSubmitted] = useState<AnalysisJob | null>(null);
  // Kept for retries of the same submission, replaced once it's accepted.
  const keyRef = useRef<string | null>(null);
  const noun = subjectType;

  const latest =
    submitted &&
    (!analysis || analysis.id === submitted.id || Date.parse(submitted.created_at) > Date.parse(analysis.created_at))
      ? submitted
      : analysis;
  const active = Boolean(latest && ANALYSIS_ACTIVE.includes(latest.status));
  const { data: polled } = useAnalysisJobQuery(latest?.id, active);
  const job = polled && polled.id === latest?.id ? polled : latest;

  function analyse() {
    keyRef.current ??= crypto.randomUUID();
    request.mutate(
      { type: subjectType, id: subjectId, key: keyRef.current },
      {
        onSuccess: (accepted) => {
          keyRef.current = null;
          setSubmitted(accepted);
        },
        onError: (err) => {
          // A network failure or server error is retried with the same key.
          if (err instanceof ApiError && err.status >= 400 && err.status < 500) keyRef.current = null;
          toast.error(submissionError(err, noun));
        },
      },
    );
  }

  const canAnalyse = canAct("ai.analyse");
  const analyseButton = (label: string, Icon: React.ElementType) =>
    canAnalyse && (
      <Button
        size="sm"
        variant={label === "Analyse" ? "default" : "outline"}
        className="w-fit"
        onClick={analyse}
        disabled={request.isPending}
      >
        <Icon aria-hidden="true" />
        {request.isPending ? "Starting..." : label}
      </Button>
    );

  if (!job) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">No iRES AI analysis yet for this {noun}.</p>
        {analyseButton("Analyse", Sparkles)}
        {!canAnalyse && <p className="text-xs text-muted-foreground">Your account can&rsquo;t request analysis.</p>}
      </div>
    );
  }

  if (ANALYSIS_ACTIVE.includes(job.status)) {
    return (
      <div role="status" className="grid gap-2 text-sm">
        <span>
          {job.progress?.stage || job.status} {job.progress?.percent !== undefined && job.progress.percent + "%"}
        </span>
        <progress className="w-full" max="100" value={job.progress?.percent} />
      </div>
    );
  }

  const ended = END_STATE[job.status];
  if (ended) {
    return (
      <div className="flex flex-col gap-3">
        <p className="flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {ended} Nothing here affects how you work this {noun}.
            {job.failure_code && <span className="mt-0.5 block font-mono text-xs opacity-80">{job.failure_code}</span>}
          </span>
        </p>
        {job.status !== "cap_reached" && analyseButton("Try again", RotateCcw)}
      </div>
    );
  }

  const outcome = OUTCOME[job.status];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {outcome && (
          <ColorBadge tone={outcome.tone} variant="outline">
            {outcome.label}
          </ColorBadge>
        )}
        <span>
          {job.threshold_crossed ? "Threshold crossed · Triaged" : "Updated"}{" "}
          {new Date(job.generated_at || job.updated_at).toLocaleString(undefined, {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </span>
      </div>
      {job.summary ? (
        // Generated text, rendered as plain text.
        <p className="text-sm whitespace-pre-wrap">{job.summary}</p>
      ) : (
        <p className="text-sm text-muted-foreground">No summary text.</p>
      )}
      {(job.status === "pending_review" || job.status === "approved") && (
        <Link href={`/ai-review?draft=${job.id}`} className="w-fit text-sm font-medium text-primary hover:underline">
          {canAct("ai.review") || canAct("ai.publish") ? "Review in iRES AI" : "Open in iRES AI"}
        </Link>
      )}
      {job.status === "approved" && subjectType === "case" && (
        <p className="text-xs text-muted-foreground">The approved guidance is on the client&rsquo;s portal case.</p>
      )}
      {(job.status === "denied" || job.status === "approved") && analyseButton("Analyse again", RotateCcw)}
    </div>
  );
}
