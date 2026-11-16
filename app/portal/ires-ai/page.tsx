"use client";

import { Sparkles } from "lucide-react";
import { RequirePermission } from "@/components/auth/require-permission";
import { EmptyState } from "@/components/shared/empty-state";
import { MockDataBanner } from "@/components/shared/mock-data-banner";
import { MockGate } from "@/components/shared/mock-gate";
import { Skeleton } from "@/components/ui/skeleton";
import { useMockPublishedReviewsQuery } from "@/lib/mocks/ai";

// The tenant's iRES AI page: only reviews the SOC has approved. No drafts,
// scan controls or worker details.
export default function PortalIresAiPage() {
  const { data: reviews, isLoading } = useMockPublishedReviewsQuery();

  return (
    <RequirePermission code="portal.read">
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl">iRES AI</h1>
          <p className="text-sm text-muted-foreground">Reviews of your security events, checked and approved by your security team.</p>
        </div>

        <MockGate>
          <MockDataBanner endpoint="GET /portal/ai/reviews" />
          {isLoading ? (
            <Skeleton className="h-32 w-full rounded-xl" />
          ) : !reviews?.length ? (
            <section className="rounded-xl border border-border bg-card shadow-sm">
              <EmptyState icon={Sparkles} title="No reviews yet" description="Reviews appear here once your security team has approved them." />
            </section>
          ) : (
            <ul className="flex flex-col gap-3">
              {reviews.map((r) => (
                <li key={r.id} className="rounded-xl border border-border bg-card p-5 shadow-sm">
                  <p className="font-heading font-bold">{r.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Published {new Date(r.published_at).toLocaleDateString(undefined, { dateStyle: "medium" })}
                  </p>
                  <p className="mt-3 text-sm whitespace-pre-wrap">{r.body}</p>
                </li>
              ))}
            </ul>
          )}
        </MockGate>
      </div>
    </RequirePermission>
  );
}
