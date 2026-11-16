import { ColorBadge, type BadgeTone } from "@/components/ui/color-badge";
import type { AiFindingSeverity, AiSummary } from "@/lib/ai/types";

const SEVERITY_TONE: Record<AiFindingSeverity, BadgeTone> = {
  critical: "red",
  high: "orange",
  medium: "amber",
  low: "slate",
};

// An iRES AI result: the summary, then each finding with its risk score,
// fix and sources.
export function AiSummaryView({ summary }: { summary: AiSummary }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm whitespace-pre-wrap">{summary.summary}</p>
      {summary.findings.length > 0 && (
        <ul className="flex flex-col gap-2">
          {summary.findings.map((f) => (
            <li key={f.title} className="rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <ColorBadge tone={SEVERITY_TONE[f.severity]} className="capitalize">{f.severity}</ColorBadge>
                <span className="text-sm font-medium">{f.title}</span>
                <span className="ml-auto text-xs text-muted-foreground tabular-nums">Risk {f.risk_score}</span>
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">Fix: </span>
                {f.recommended_fix}
              </p>
              {f.citations.length > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Sources:{" "}
                  {f.citations.map((c) => `${c.source} (${c.ref}${c.detail ? `, ${c.detail}` : ""})`).join("; ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
