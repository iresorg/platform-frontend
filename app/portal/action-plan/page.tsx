"use client";

import { useState } from "react";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import { Can } from "@/components/auth/can";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { ColorBadge } from "@/components/ui/color-badge";
import { useAcknowledgeCaseMutation, usePortalActionPlanQuery } from "@/lib/portal/queries";
import type { PortalActionItem } from "@/lib/portal/types";

export default function ActionPlanPage() {
  const [page, setPage] = useState(1);
  const { data, isPending, isError, refetch } = usePortalActionPlanQuery(page);
  const acknowledge = useAcknowledgeCaseMutation();

  async function confirm(item: PortalActionItem) {
    try {
      await acknowledge.mutateAsync({ id: item.id, guidanceRevision: item.guidance_revision });
      toast.success("Action confirmed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't confirm this action.");
      void refetch();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl">Action plan</h1>
        <p className="text-sm text-muted-foreground">Recommendations your security team has published for your incidents.</p>
      </div>
      {isPending && <p role="status" className="text-sm text-muted-foreground">Loading recommendations…</p>}
      {isError ? (
        <EmptyState icon={ClipboardCheck} title="Couldn’t load the action plan" action={<Button variant="outline" onClick={() => void refetch()}>Try again</Button>} />
      ) : data?.count === 0 ? (
        <EmptyState icon={ClipboardCheck} title="No published recommendations" description="Recommendations from your security team will appear here." />
      ) : (
        data?.results.map((item) => (
          <section key={item.id} className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className="font-heading font-bold">
                <Link href={"/portal/incidents/" + item.id} className="hover:underline">{item.title}</Link>
              </h2>
              <ColorBadge tone={item.acknowledged_at ? "emerald" : "amber"} variant="outline">
                {item.acknowledged_at ? "Confirmed" : "Action needed"}
              </ColorBadge>
            </div>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm">{item.customer_guidance}</p>
            {item.acknowledged_at ? (
              <p className="mt-3 text-xs text-muted-foreground">
                Confirmed {new Date(item.acknowledged_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
              </p>
            ) : (
              <Can code="portal.plan.complete">
                <Button size="sm" className="mt-3" disabled={acknowledge.isPending} onClick={() => void confirm(item)}>
                  Confirm action taken
                </Button>
              </Can>
            )}
          </section>
        ))
      )}
      {(page > 1 || data?.next) && (
        <nav aria-label="Action plan pages" className="flex justify-between gap-2">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <Button variant="outline" disabled={!data?.next} onClick={() => setPage(page + 1)}>Next</Button>
        </nav>
      )}
    </div>
  );
}
