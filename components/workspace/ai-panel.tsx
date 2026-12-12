"use client";
import { useSecurityAction } from "@/lib/security";
import { Button } from "@/components/ui/button";
import { useCanAct } from "@/hooks/use-can";
import { Sparkles } from "lucide-react";
import { AiAnalysisPanel } from "@/components/ai/ai-analysis-panel";
import type { Incident } from "@/lib/incidents/types";

// Card 10 — the case's iRES AI panel.
export function AiPanel({ incident }: { incident: Incident }) {
  const action = useSecurityAction();
  const can = useCanAct();
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <h2 className="mb-3 flex items-center gap-2 font-heading font-bold">
        <Sparkles className="size-4 text-ocean" aria-hidden="true" />
        iRES AI
      </h2>
      <AiAnalysisPanel subjectType="case" subjectId={incident.id} analysis={incident.ai_analysis} />
      {can("ai.analyse") && (
        <Button
          size="sm"
          variant="outline"
          className="mt-3"
          disabled={action.isPending}
          onClick={() => action.mutate({ path: "cases/" + incident.id + "/ai/report/", key: crypto.randomUUID() })}
        >
          Generate report draft
        </Button>
      )}
    </section>
  );
}
