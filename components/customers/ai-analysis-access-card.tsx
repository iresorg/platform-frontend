"use client";

import { Button } from "@/components/ui/button";
import { SkeletonCard } from "@/components/shared/skeletons";
import {
  useCustomerAIAnalysisAccessQuery,
  useUpdateCustomerAIAnalysisAccessMutation,
} from "@/lib/customers/queries";

export function AIAnalysisAccessCard({ customerId }: { customerId: string }) {
  const access = useCustomerAIAnalysisAccessQuery(customerId);
  const update = useUpdateCustomerAIAnalysisAccessMutation(customerId);
  const enabled = access.data?.enabled;

  if (access.isPending && !access.isError) return <SkeletonCard className="h-24" />;

  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="space-y-1">
        <h2 className="font-heading font-bold">AI analysis</h2>
        <p className="text-sm text-muted-foreground" role="status">
          {enabled === undefined ? "Access status unavailable" : enabled ? "Enabled for this customer" : "Disabled for this customer"}
        </p>
        {enabled === false && <p className="text-sm text-muted-foreground">Enable for customers entitled to paid AI analysis.</p>}
        {(update.error || access.error) && (
          <p className="text-sm text-destructive" role="alert">{(update.error || access.error)?.message}</p>
        )}
      </div>
      {access.isError ? (
        <Button size="sm" variant="outline" onClick={() => void access.refetch()}>Retry</Button>
      ) : enabled !== undefined && (
        <Button
          size="sm"
          variant={enabled ? "outline" : "default"}
          disabled={update.isPending || access.isFetching}
          onClick={() => update.mutate(!enabled)}
        >
          {update.isPending ? "Saving…" : enabled ? "Disable AI analysis" : "Enable AI analysis"}
        </Button>
      )}
    </section>
  );
}
