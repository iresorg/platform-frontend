import { Sparkles } from "lucide-react";
import { AiAnalysisPanel } from "@/components/ai/ai-analysis-panel";
import type { Incident } from "@/lib/incidents/types";

// Until the backend exposes each case's risk threshold, a High or Critical
// case counts as over it, so its summary is already there.
export function caseCrossesThreshold(incident: Pick<Incident, "severity">): boolean {
  return incident.severity === "HIGH" || incident.severity === "CRITICAL";
}

// Card 10 — the case's iRES AI panel.
export function AiPanel({ incident }: { incident: Incident }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <h2 className="mb-3 flex items-center gap-2 font-heading font-bold">
        <Sparkles className="size-4 text-ocean" aria-hidden="true" />
        iRES AI
      </h2>
      <AiAnalysisPanel
        target={{ kind: "case", id: incident.id }}
        thresholdCrossed={caseCrossesThreshold(incident)}
        asset={incident.agent_name || undefined}
        label={incident.title}
        allowScan
      />
    </section>
  );
}
