"use client";
import { useCan } from "@/hooks/use-can";
import { useSecurity, useSecurityAction, type Finding } from "@/lib/security";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { field } from "@/components/ai/report-center";
import { AiAnalysisPanel } from "@/components/ai/ai-analysis-panel";
import { useAuth } from "@/components/auth/auth-provider";
import { Severity } from "./charts";

export function Detail({ id, scope, close }: { id: string; scope: string; close: () => void }) {
  const detail = useSecurity<Finding>(id ? "findings/" + id + "/?" + scope : "");
  const action = useSecurityAction();
  const { user } = useAuth();
  const lead = useCan()("asset.write");
  const f = detail.data;
  return (
    <Dialog open={!!id} onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{f?.title ?? "Finding"}</DialogTitle>
        </DialogHeader>
        {detail.isError ? (
          "Couldn’t load this finding."
        ) : !f ? (
          "Loading…"
        ) : (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <Severity value={f.severity} />
              <span>{f.status}</span>
              {f.cve && (
                <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(f.cve!)}>
                  Copy CVE
                </Button>
              )}
            </div>
            <p>{f.description}</p>
            <section className="rounded-lg bg-muted p-4">
              {f.asset ? (
                <>
                  <strong>
                    {f.asset.hostname} · {f.asset.branch}
                  </strong>
                  <p>
                    {f.asset.ip} · {f.asset.os} · {f.asset.criticality} criticality
                  </p>
                </>
              ) : (
                "Asset match requires review"
              )}
            </section>
            <h3 className="font-semibold">Why this score</h3>
            <p>
              {f.risk_score ?? "Score pending"} · CVSS {f.cvss ?? "Pending"} · EPSS {f.epss ?? "Unavailable"} ·{" "}
              {f.kev ? "Known exploitation" : "Outside KEV"} ·{" "}
              {f.asset?.internet_facing ? "Internet-facing" : "Internal"}
            </p>
            <p>{f.deadline ? "Due " + new Date(f.deadline).toLocaleString() : "Deadline pending"}</p>
            <h3 className="font-semibold">Sources and references</h3>
            {f.evidence.map((r, i) => (
              <p key={i}>
                {r.source} · {r.package} {r.version} · {r.status}{" "}
                {/^https?:\/\//.test(r.reference) && (
                  <a className="underline" target="_blank" rel="noreferrer" href={r.reference}>
                    Reference
                  </a>
                )}
              </p>
            ))}
            <h3 className="font-semibold">Other affected assets</h3>
            <p>{f.other_assets.map((a) => a.hostname + " · " + a.branch).join(", ") || "None in scope"}</p>
            <details>
              <summary>Timeline</summary>
              {f.events.map((event, i) => (
                <p key={i}>
                  {new Date(event.created_at).toLocaleString()} · {event.kind} {event.detail}
                </p>
              ))}
            </details>
            {lead && f.status === "open" && (
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const values = new FormData(e.currentTarget);
                  action.mutate({
                    path: "findings/" + id + "/accept/",
                    tenant: f.tenant_id,
                    data: { reason: values.get("reason"), until: new Date(String(values.get("until"))).toISOString() },
                  });
                }}
              >
                <input className={field} placeholder="Acceptance reason" name="reason" required />
                <input className={field} aria-label="Expires" name="until" type="datetime-local" required />
                <Button disabled={action.isPending}>Accept risk</Button>
              </form>
            )}
            {lead && f.status === "accepted" && (
              <Button
                disabled={action.isPending}
                onClick={() => action.mutate({ path: "findings/" + id + "/reopen/", tenant: f.tenant_id })}
              >
                Reopen
              </Button>
            )}
            <h3 className="font-semibold">Explain with iRES AI</h3>
            {f.tenant_id === user?.customer_id ? (
              <AiAnalysisPanel key={id} subjectType="finding" subjectId={id} analysis={f.ai} />
            ) : (
              <p>Select the client to request analysis.</p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
