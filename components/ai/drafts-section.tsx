"use client";

import { ReviewContent } from "./review-content";
import { field } from "./report-center";
import type { Action } from "@/lib/security";
import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { RelativeTime } from "@/components/shared/relative-time";
import { TenantVisibleMark } from "@/components/shared/tenant-visible-mark";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useCanAct } from "@/hooks/use-can";
import { ApiError } from "@/lib/api-error";
import {
  aiKeys,
  useApproveDraftMutation,
  useDenyDraftMutation,
  useDraftQuery,
  useDraftsQuery,
  useEditDraftMutation,
} from "@/lib/ai/queries";
import { AI_TEXT_MAX, type AnalysisDraftDetail } from "@/lib/ai/types";
import { cn } from "cn";

const subjectHref = (d: { subject_type: string; subject_id: string }) =>
  d.subject_type === "scan"
    ? "/ai-review"
    : d.subject_type === "finding"
      ? "/vulnerabilities?id=" + d.subject_id
      : d.subject_type === "case"
        ? `/cases/${d.subject_id}`
        : `/alerts/${d.subject_id}`;

function CharCount({ text }: { text: string }) {
  return (
    <span
      className={cn("text-xs tabular-nums", text.length > AI_TEXT_MAX ? "text-destructive" : "text-muted-foreground")}
    >
      {text.length.toLocaleString()} / {AI_TEXT_MAX.toLocaleString()}
    </span>
  );
}

// One pending draft. Text the reviewer typed stays put through a conflict,
// so they can reconcile it against the latest saved version.
function DraftReview({ draft, onDecided }: { draft: AnalysisDraftDetail; onDecided: () => void }) {
  const canAct = useCanAct();
  const queryClient = useQueryClient();
  const canEdit = canAct("ai.review");
  const canPublish = canAct("ai.publish");
  const isCase = draft.subject_type === "case";
  const [summary, setSummary] = useState(draft.summary);
  const [guidance, setGuidance] = useState("");
  const [title, setTitle] = useState("Security review");
  const [severity, setSeverity] = useState("Untriaged");
  const [actions, setActions] = useState<Action[]>([]);
  const publication = { title, summary: guidance, severity_word: severity, actions };

  const [conflict, setConflict] = useState(false);
  const edit = useEditDraftMutation();
  const approve = useApproveDraftMutation();
  const deny = useDenyDraftMutation();
  const busy = edit.isPending || approve.isPending || deny.isPending;
  const summaryDirty = summary !== draft.summary;
  const tooLong = summary.length > AI_TEXT_MAX || guidance.length > AI_TEXT_MAX;

  function handle(err: unknown, fallback: string) {
    if (err instanceof ApiError && err.status === 409) {
      // Reload the draft for its latest text and revisions; their text stays.
      void queryClient.invalidateQueries({ queryKey: aiKeys.all });
      setConflict(true);
      toast.error(
        "This draft or the client's guidance changed since you opened it. Check the latest version, then try again.",
      );
      return;
    }
    toast.error(err instanceof Error ? err.message : fallback);
  }

  async function save() {
    try {
      const updated = await edit.mutateAsync({ id: draft.id, revision: draft.revision, summary });
      setSummary(updated.summary);
      setConflict(false);
      toast.success("Summary saved.");
    } catch (err) {
      handle(err, "Couldn't save the summary.");
    }
  }

  async function approveDraft() {
    try {
      await approve.mutateAsync({
        id: draft.id,
        payload: isCase
          ? {
              publication,
              revision: draft.revision,
              guidance_revision: draft.guidance_revision ?? 0,
              customer_guidance: guidance,
            }
          : { publication, revision: draft.revision },
      });
      toast.success(isCase ? "Approved. The client's portal case now shows this guidance." : "Approved.");
      onDecided();
    } catch (err) {
      handle(err, "Couldn't approve the draft.");
    }
  }

  async function denyDraft() {
    try {
      await deny.mutateAsync({ id: draft.id, revision: draft.revision });
      toast.success("Draft denied.");
      onDecided();
    } catch (err) {
      handle(err, "Couldn't deny the draft.");
    }
  }

  const original = draft.original_draft?.summary;

  return (
    <div className="flex flex-col gap-4">
      {conflict && (
        <p className="flex items-start gap-2 rounded-md bg-tone-amber-bg px-3 py-2 text-sm text-tone-amber-fg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Someone else changed this draft. The latest saved summary is shown below; your edits are kept in the box.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            {conflict ? "Latest saved summary" : "What iRES AI wrote"}
          </p>
          <p className="rounded-md border border-border bg-muted/40 p-3 text-sm whitespace-pre-wrap">
            {(conflict ? draft.summary : (original ?? draft.summary)) || "No text."}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="draft-summary">Internal summary</Label>
            <CharCount text={summary} />
          </div>
          <Textarea
            id="draft-summary"
            rows={8}
            value={summary}
            readOnly={!canEdit}
            onChange={(e) => setSummary(e.target.value)}
          />
          {canEdit && (
            <Button
              size="sm"
              variant="outline"
              className="w-fit"
              disabled={!summaryDirty || busy || summary.length > AI_TEXT_MAX}
              onClick={() => void save()}
            >
              {edit.isPending ? "Saving..." : "Save summary"}
            </Button>
          )}
        </div>
      </div>

      {draft.subject_type === "scan" && (
        <details>
          <summary>Assessment findings</summary>
          <pre className="mt-2 max-h-72 overflow-auto rounded bg-muted p-3 text-xs whitespace-pre-wrap">
            {JSON.stringify(draft.original_draft?.findings, null, 2)}
          </pre>
        </details>
      )}
      {canPublish && (
        <TenantVisibleMark label="Approval publishes the preview to the client">
          <div className="grid gap-3">
            <input
              className={field}
              aria-label="Review title"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <select
              className={field}
              aria-label="Severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
            >
              {["Untriaged", "Low", "Medium", "High", "Critical"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <div className="flex flex-col gap-1.5">
              <p className="text-xs text-muted-foreground">
                Current guidance:{" "}
                {draft.current_guidance ? (
                  <span className="whitespace-pre-wrap text-foreground">{draft.current_guidance}</span>
                ) : (
                  "none yet"
                )}
              </p>
              <div className="flex items-center justify-between">
                <Label htmlFor="draft-guidance">New guidance for the client</Label>
                <CharCount text={guidance} />
              </div>
              <Textarea
                id="draft-guidance"
                rows={5}
                value={guidance}
                readOnly={!canPublish}
                onChange={(e) => setGuidance(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">The client will need to acknowledge it again.</p>
            </div>
            {actions.map((a, i) => (
              <div key={i} className="flex flex-wrap gap-2">
                {(["text", "device", "deadline"] as const).map((k) => (
                  <input
                    key={k}
                    className={field}
                    aria-label={k}
                    placeholder={k === "text" ? "Action" : k}
                    type={k === "deadline" ? "date" : "text"}
                    value={a[k] || ""}
                    onChange={(e) =>
                      setActions(
                        actions.map((item, n) =>
                          n === i ? { ...item, [k]: e.target.value || (k === "deadline" ? null : "") } : item,
                        ),
                      )
                    }
                  />
                ))}
                <Button variant="ghost" onClick={() => setActions(actions.filter((_, n) => n !== i))}>
                  Remove
                </Button>
              </div>
            ))}
            <Button
              className="w-fit"
              variant="outline"
              onClick={() => setActions([...actions, { text: "", device: "", deadline: null }])}
            >
              Add action
            </Button>
            <div className="rounded-xl border bg-card p-4">
              <ReviewContent review={publication} incident={isCase ? draft.subject_id : null} />
            </div>
          </div>
        </TenantVisibleMark>
      )}

      {(canPublish || canEdit) && (
        <div className="flex flex-wrap items-center gap-2">
          {canPublish && (
            <Button
              disabled={
                busy ||
                summaryDirty ||
                tooLong ||
                !guidance.trim() ||
                !title.trim() ||
                actions.some((a) => !a.text.trim())
              }
              onClick={() => void approveDraft()}
            >
              {approve.isPending ? "Approving..." : "Approve"}
            </Button>
          )}
          {canEdit && (
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={busy}
              onClick={() => void denyDraft()}
            >
              {deny.isPending ? "Denying..." : "Deny"}
            </Button>
          )}
          {summaryDirty && <span className="text-xs text-muted-foreground">Save the summary before approving.</span>}
        </div>
      )}
      {!canPublish && !canEdit && (
        <p className="text-sm text-muted-foreground">You can read drafts, but not review them.</p>
      )}
    </div>
  );
}

export function DraftsSection({ initialDraftId }: { initialDraftId?: string | null }) {
  const canEdit = useCanAct()("ai.review");
  const edit = useEditDraftMutation();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error } = useDraftsQuery(page);
  const [selectedId, setSelectedId] = useState<string | null>(initialDraftId ?? null);
  const rows = data?.results ?? [];
  const activeId = selectedId ?? rows[0]?.id ?? null;
  const { data: detail, isLoading: detailLoading, isError: detailError } = useDraftQuery(activeId);

  return (
    <section className="flex flex-col gap-3" aria-labelledby="drafts-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="drafts-heading" className="font-heading font-bold">
          Drafts waiting for review{" "}
          {data ? <span className="text-sm font-normal text-muted-foreground">({data.count})</span> : null}
        </h2>
        {data && (data.next || data.previous) && (
          <div className="flex items-center gap-1">
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Previous page"
              disabled={!data.previous}
              onClick={() => {
                setPage((p) => p - 1);
                setSelectedId(null);
              }}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <span className="text-xs text-muted-foreground">Page {page}</span>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Next page"
              disabled={!data.next}
              onClick={() => {
                setPage((p) => p + 1);
                setSelectedId(null);
              }}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : isError ? (
        <p className="rounded-xl border border-border bg-card px-4 py-8 text-center text-sm text-destructive shadow-sm">
          {error instanceof ApiError && error.status === 403
            ? "Your account can't view iRES AI drafts for this client."
            : `Couldn't load drafts${error instanceof Error ? `: ${error.message}` : "."}`}
        </p>
      ) : !rows.length && !selectedId ? (
        <p className="rounded-xl border border-border bg-card px-4 py-10 text-center text-sm text-muted-foreground shadow-sm">
          Nothing waiting for review. Drafts arrive here when an analysis finishes.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <ul className="flex flex-col gap-2">
            {rows.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(d.id)}
                  aria-current={activeId === d.id ? "true" : undefined}
                  className={cn(
                    "w-full cursor-pointer rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                    activeId === d.id ? "border-ocean bg-tone-blue-bg/40" : "border-border bg-card hover:bg-muted",
                  )}
                >
                  <p className="line-clamp-2 font-medium">{d.summary || "No summary text"}</p>
                  <p className="text-xs text-muted-foreground capitalize">
                    {d.subject_type} · <RelativeTime iso={d.created_at} />
                  </p>
                </button>
              </li>
            ))}
          </ul>
          <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-sm">
            {detailLoading ? (
              <Skeleton className="h-48 w-full" />
            ) : detailError || !detail ? (
              <p className="text-sm text-muted-foreground">This draft isn&rsquo;t available any more.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-heading text-lg font-bold capitalize">{detail.subject_type} analysis</h3>
                  <Link href={subjectHref(detail)} className="text-sm font-medium text-primary hover:underline">
                    Open the {detail.subject_type}
                  </Link>
                </div>
                {detail.status === "pending_review" ? (
                  <DraftReview key={detail.id} draft={detail} onDecided={() => setSelectedId(null)} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {detail.status === "approved" && canEdit && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={edit.isPending}
                        onClick={() =>
                          edit.mutate(
                            { id: detail.id, revision: detail.revision, summary: detail.summary },
                            { onError: () => toast.error("Another review may already be active.") },
                          )
                        }
                      >
                        Create new version
                      </Button>
                    )}
                    This draft was {detail.status.replace("_", " ")}
                    {detail.decided_at ? (
                      <>
                        {" "}
                        <RelativeTime iso={detail.decided_at} />
                      </>
                    ) : (
                      ""
                    )}
                    .
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
