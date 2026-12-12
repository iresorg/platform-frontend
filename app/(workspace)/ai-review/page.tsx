"use client";
import { AnalysisSettings } from "@/components/ai/analysis-settings";
import { useCan } from "@/hooks/use-can";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { RequirePermission } from "@/components/auth/require-permission";
import { DraftsSection } from "@/components/ai/drafts-section";
import { ReportCenter, card } from "@/components/ai/report-center";
import { useSecurity } from "@/lib/security";
import type { AnalysisJob } from "@/lib/ai/types";

function Workspace() {
  const can = useCan();
  const params = useSearchParams();
  const { data, isError } = useSecurity<{ worker: string; running: number; queued: number; active: AnalysisJob[] }>(
    "ai/activity/",
    15000,
  );
  return (
    <div className="space-y-6">
      <h1 className="text-xl">iRES AI</h1>
      <section className={card + " space-y-2 text-sm"}>
        {data ? (
          <>
            <h2 className="font-medium">
              Worker · {data.worker} · {data.running} running · {data.queued} queued
            </h2>
            {data.active.map((j) => (
              <div key={j.id} className="flex items-center gap-3">
                <strong className="capitalize">{j.subject_type}</strong>
                {j.progress?.stage || j.status}
                <progress max="100" value={j.progress?.percent} className="flex-1" />
              </div>
            ))}
          </>
        ) : isError ? (
          "Queue status unavailable."
        ) : (
          "Checking activity…"
        )}
      </section>
      {can("ai.review") && <AnalysisSettings />}
      <DraftsSection initialDraftId={params.get("draft")} />
      <ReportCenter />
    </div>
  );
}
export default function AIPage() {
  return (
    <RequirePermission code="ai.view">
      <Suspense>
        <Workspace />
      </Suspense>
    </RequirePermission>
  );
}
