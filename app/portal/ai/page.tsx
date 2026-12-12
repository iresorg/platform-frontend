"use client";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { ReviewContent } from "@/components/ai/review-content";
import { ReportCenter, Pager, card, field } from "@/components/ai/report-center";
import { useSecurity, useSecurityAction, type Page, type Review } from "@/lib/security";
export default function PortalAI() {
  const { user } = useAuth();
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const reviews = useSecurity<Page<Review>>(
    "portal/ai/reviews/?page=" + page + (filter ? "&needs_action=" + filter : ""),
  );
  const ack = useSecurityAction();
  return (
    <div className="mx-auto grid max-w-5xl gap-5">
      <header>
        <h1 className="text-2xl">iRES AI</h1>
        <p className="text-sm text-muted-foreground">
          Reviews from the iRES team, checked by an analyst before they reach you.
        </p>
      </header>
      <select
        className={field + " w-fit"}
        value={filter}
        aria-label="Review status"
        onChange={(e) => {
          setPage(1);
          setFilter(e.target.value);
        }}
      >
        <option value="">All</option>
        <option value="true">Needs action</option>
        <option value="false">Done</option>
      </select>
      {reviews.isLoading ? (
        <p>Loading reviews…</p>
      ) : reviews.isError ? (
        <p role="alert">Couldn’t load your reviews.</p>
      ) : reviews.data?.count === 0 ? (
        <p className={card}>
          {filter
            ? "No matching reviews."
            : "No reviews yet. When our analysts review something for you, it appears here."}
        </p>
      ) : (
        reviews.data?.results.map((r) => (
          <details className={card} key={r.id}>
            <summary className="cursor-pointer font-medium">
              {r.title} · {r.severity_word}{" "}
              <span className="float-right text-sm text-muted-foreground">
                {r.created_at.slice(0, 10)} · {r.acknowledged_at ? "Done" : "New"}
              </span>
              <span className="block text-sm text-muted-foreground">
                {r.actions[0]?.device || (r.case_id ? "Incident" : "")}
              </span>
            </summary>
            <div className="mt-4 space-y-4 border-t pt-4">
              <ReviewContent review={r} incident={r.case_id} />
              {!r.acknowledged_at && user?.role !== "admin" && (
                <Button
                  disabled={ack.isPending}
                  onClick={() => ack.mutate({ path: "portal/ai/reviews/" + r.id + "/acknowledge/" })}
                >
                  We’ve done this
                </Button>
              )}
            </div>
          </details>
        ))
      )}
      <Pager page={page} setPage={setPage} data={reviews.data} />
      <ReportCenter portal />
    </div>
  );
}
