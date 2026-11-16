"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, FileText } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { RelativeTime } from "@/components/shared/relative-time";
import { TenantPreview, TenantVisibleMark } from "@/components/shared/tenant-visible-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { AiDraft, AiDraftStatus } from "@/lib/ai/types";
import {
  hasPlaceholderDefect,
  useMockCreateReportFromDraftMutation,
  useMockDraftActionMutation,
  useMockDraftsQuery,
} from "@/lib/mocks/ai";
import { cn } from "cn";

const FILTERS: { id: AiDraftStatus; label: string }[] = [
  { id: "pending_review", label: "Pending" },
  { id: "approved", label: "Published" },
  { id: "denied", label: "Denied" },
];

function sourceLink(d: AiDraft) {
  return d.target.kind === "case" ? `/cases/${d.target.id}` : `/alerts/${d.target.id}`;
}

function PendingDraft({ draft }: { draft: AiDraft }) {
  const { user } = useAuth();
  const action = useMockDraftActionMutation();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(draft.title);
  const [body, setBody] = useState(draft.body);
  const [denying, setDenying] = useState(false);
  const [reason, setReason] = useState("");
  const defect = hasPlaceholderDefect(body);
  const dirty = title !== draft.title || body !== draft.body;

  async function run(change: Parameters<typeof action.mutateAsync>[0], done: string) {
    try {
      await action.mutateAsync(change);
      toast.success(done);
      setEditing(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't update the draft.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {defect && (
        <p className="flex items-start gap-1.5 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          A redaction placeholder such as [HOST_1] is still in the text. Edit it out, or deny the draft and report it to Backend.
        </p>
      )}
      {editing ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="draft-title">Title</Label>
              <Input id="draft-title" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="draft-body">Text</Label>
              <Textarea id="draft-body" rows={9} value={body} onChange={(e) => setBody(e.target.value)} />
            </div>
          </div>
          <TenantPreview title={title} body={body} />
        </div>
      ) : (
        <TenantPreview title={title} body={body} />
      )}

      <TenantVisibleMark label="Approving publishes this to the tenant's iRES AI page">
        <p className="text-xs text-muted-foreground">Edit and Deny keep it internal. Nothing reaches the tenant on its own.</p>
      </TenantVisibleMark>

      {denying ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="deny-reason">Why deny it?</Label>
          <Textarea id="deny-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Shown to the analyst, not the tenant." />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={!reason.trim() || action.isPending}
              onClick={() => user && void run({ id: draft.id, action: "deny", reviewer: user.email, reason: reason.trim() }, "Draft denied.")}
            >
              Deny draft
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDenying(false)}>Back</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={defect || action.isPending || !title.trim() || !body.trim()}
            onClick={() => user && void run({ id: draft.id, action: "approve", reviewer: user.email, title: title.trim(), body: body.trim() }, "Approved and published to the tenant.")}
          >
            {action.isPending ? "Saving..." : "Approve"}
          </Button>
          {editing ? (
            <>
              <Button variant="outline" disabled={!dirty || action.isPending} onClick={() => void run({ id: draft.id, action: "edit", title: title.trim(), body: body.trim() }, "Draft saved.")}>
                Save edits
              </Button>
              <Button variant="ghost" onClick={() => { setTitle(draft.title); setBody(draft.body); setEditing(false); }}>Discard</Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setEditing(true)}>Edit</Button>
          )}
          <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDenying(true)}>Deny</Button>
        </div>
      )}
    </div>
  );
}

function PublishedDraft({ draft }: { draft: AiDraft }) {
  const { user } = useAuth();
  const createReport = useMockCreateReportFromDraftMutation();

  async function makeReport() {
    if (!user) return;
    try {
      await createReport.mutateAsync({ id: draft.id, createdBy: user.email });
      toast.success("Report created. It's on the Reports page.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't create the report.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <TenantVisibleMark label={`Published to the tenant${draft.reviewed_by ? ` by ${draft.reviewed_by}` : ""}`}>
        <p className="text-sm font-medium">{draft.title}</p>
        <p className="text-sm whitespace-pre-wrap">{draft.body}</p>
      </TenantVisibleMark>
      {draft.report_id ? (
        <p className="text-sm text-muted-foreground">
          Report created.{" "}
          <Link href="/reports" className="font-medium text-primary hover:underline">View in Reports</Link>
        </p>
      ) : (
        <Button className="w-fit" variant="outline" disabled={createReport.isPending} onClick={() => void makeReport()}>
          <FileText aria-hidden="true" />
          {createReport.isPending ? "Creating..." : "Create report"}
        </Button>
      )}
    </div>
  );
}

export function DraftsSection({ initialDraftId }: { initialDraftId?: string | null }) {
  const { data: drafts, isLoading } = useMockDraftsQuery();
  const linked = drafts?.find((d) => d.id === initialDraftId);
  const [filter, setFilter] = useState<AiDraftStatus | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialDraftId ?? null);
  const activeFilter = filter ?? linked?.status ?? "pending_review";
  const rows = drafts?.filter((d) => d.status === activeFilter);
  const selected = rows?.find((d) => d.id === selectedId) ?? rows?.[0] ?? null;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="drafts-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="drafts-heading" className="font-heading font-bold">Report drafts</h2>
        <div role="tablist" aria-label="Draft status" className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              role="tab"
              type="button"
              aria-selected={activeFilter === f.id}
              onClick={() => { setFilter(f.id); setSelectedId(null); }}
              className={cn(
                "cursor-pointer rounded-md px-3 py-1 text-sm font-medium transition-colors",
                activeFilter === f.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {f.label} <span className="text-xs text-muted-foreground tabular-nums">{drafts?.filter((d) => d.status === f.id).length ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : !rows?.length ? (
        <p className="rounded-xl border border-border bg-card px-4 py-10 text-center text-sm text-muted-foreground shadow-sm">
          {activeFilter === "pending_review"
            ? "Nothing waiting for approval. Drafts arrive here when an analyst selects Generate report."
            : activeFilter === "approved"
              ? "Nothing published yet."
              : "No denied drafts."}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <ul className="flex flex-col gap-2">
            {rows.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(d.id)}
                  aria-current={selected?.id === d.id ? "true" : undefined}
                  className={cn(
                    "w-full cursor-pointer rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                    selected?.id === d.id ? "border-ocean bg-tone-blue-bg/40" : "border-border bg-card hover:bg-muted"
                  )}
                >
                  <p className="font-medium">{d.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {d.tenant_name} · <RelativeTime iso={d.created_at} />
                  </p>
                </button>
              </li>
            ))}
          </ul>
          {selected && (
            <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-heading text-lg font-bold">{selected.title}</h3>
                <Link href={sourceLink(selected)} className="text-sm font-medium text-primary hover:underline">
                  Open the {selected.target.kind}
                </Link>
              </div>
              <p className="text-xs text-muted-foreground">
                {selected.tenant_name} · from {selected.created_by} · <RelativeTime iso={selected.created_at} />
              </p>
              {selected.status === "pending_review" ? (
                <PendingDraft key={selected.id} draft={selected} />
              ) : selected.status === "approved" ? (
                <PublishedDraft draft={selected} />
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-muted-foreground">Denied by {selected.reviewed_by}.</p>
                  {selected.deny_reason && <p className="rounded-md bg-muted/60 px-3 py-2 text-sm">{selected.deny_reason}</p>}
                  <p className="text-sm whitespace-pre-wrap text-muted-foreground">{selected.body}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
