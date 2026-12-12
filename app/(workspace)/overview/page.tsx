"use client";

import { useRouter } from "next/navigation";
import { AlertTriangle, Clock, HardDrive, HelpCircle, Sparkles, UserX } from "lucide-react";
import { ChartsRow } from "@/components/queue/charts-row";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/auth/auth-provider";
import { useCan } from "@/hooks/use-can";
import { useMetricsOverviewQuery } from "@/lib/metrics/queries";

// A1 · SOC overview. Every number comes from /metrics/overview — never
// counted across a paginated /cases response. A tile click lands on the
// queue with the matching filter applied.
export default function OverviewPage() {
  const router = useRouter();
  const can = useCan();
  const { data: metrics, isLoading } = useMetricsOverviewQuery();
  const { user } = useAuth();
  // ai_pending is per client, so it needs the active tenant; the backend
  // returns null when it can't pick a single authorised one.
  const { data: tenantMetrics } = useMetricsOverviewQuery(user?.customer_id);
  const counts=tenantMetrics?.ai_pending_breakdown;
  const aiPending = tenantMetrics?.ai_pending;

  const tiles: {
    key: string;
    label: string;
    value: number | string | undefined;
    icon: React.ElementType;
    tint: string;
    href: string | null;
    note?: string;
  }[] = [
    { key: "unassigned", label: "Unassigned (no analyst)", value: metrics?.unassigned, icon: UserX, tint: "bg-tone-blue-bg text-tone-blue-fg", href: "/cases?tile=unassigned" },
    { key: "nearsla", label: "Near SLA breach", value: metrics?.near_sla_breach, icon: Clock, tint: "bg-tone-amber-bg text-tone-amber-fg", href: "/cases?tile=nearsla" },
    { key: "critical", label: "Critical", value: metrics?.critical, icon: AlertTriangle, tint: "bg-tone-red-bg text-tone-red-fg", href: "/cases?severity=CRITICAL" },
    { key: "unmapped", label: "Unmapped (tenant unclear)", value: metrics?.no_customer, icon: HelpCircle, tint: "bg-tone-gray-bg text-tone-gray-fg", href: null },
    { key: "endpoints", label: "Endpoints active", value: metrics?.endpoints ? `${metrics.endpoints.active}/${metrics.endpoints.total}` : undefined, icon: HardDrive, tint: "bg-tone-green-bg text-tone-green-fg", href: "/fleet" },
  ];
  if (can("ai.view")) {
    tiles.push({
      key: "ai",
      label: "iRES AI pending",
      value: aiPending ?? undefined,
      icon: Sparkles,
      tint: "bg-tone-blue-bg text-tone-blue-fg",
      href: "/ai-review",
      note: counts ? [counts.analyses+" analyses",counts.scans+" scans",counts.reports+" reports"].join(" · ") : user?.tenant_name ? `Drafts waiting for review · ${user.tenant_name}` : "Pick a client to see this",
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl">SOC Overview</h1>
        <p className="text-sm text-muted-foreground">Where things stand right now, across every tenant.</p>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          {tiles.map(({ key, label, value, icon: Icon, tint, href, note }) => {
            const body = (
              <>
                <div className={`flex size-11 shrink-0 items-center justify-center rounded-full ${tint}`}>
                  <Icon className="size-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-2xl leading-none font-bold tabular-nums">{value ?? "—"}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{label}</p>
                  {note && <p className="mt-0.5 text-[11px] text-muted-foreground/80">{note}</p>}
                </div>
              </>
            );
            return href ? (
              <button
                key={key}
                type="button"
                onClick={() => router.push(href)}
                className="flex cursor-pointer items-center gap-4 rounded-xl border border-border bg-card px-5 py-4 text-left shadow-sm transition-colors hover:border-ocean/60"
              >
                {body}
              </button>
            ) : (
              <div key={key} className="flex items-center gap-4 rounded-xl border border-border bg-card px-5 py-4 shadow-sm">
                {body}
              </div>
            );
          })}
        </div>
      )}


      <ChartsRow />
    </div>
  );
}
