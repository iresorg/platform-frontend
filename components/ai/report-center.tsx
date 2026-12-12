"use client";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useCanAct } from "@/hooks/use-can";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSecurity, useSecurityAction, download, type Page, type Review } from "@/lib/security";

type Report = { id: string; type: string; period: string; title: string; shared: boolean };
type Request = Report & { status: string; note: string; decline_reason: string; report_id: string | null };
export const field = "rounded-md border border-border bg-background px-3 py-2 text-sm";
export const card = "rounded-xl border border-border bg-card p-5 shadow-sm";
export function Pager({
  page,
  setPage,
  data,
}: {
  page: number;
  setPage: (page: number) => void;
  data?: Page<unknown>;
}) {
  if (!data || (!data.previous && !data.next)) return null;
  return (
    <div className="flex items-center justify-end gap-3 text-sm">
      <Button type="button" variant="outline" size="sm" disabled={!data.previous} onClick={() => setPage(page - 1)}>
        Previous
      </Button>
      {page}
      <Button type="button" variant="outline" size="sm" disabled={!data.next} onClick={() => setPage(page + 1)}>
        Next
      </Button>
    </div>
  );
}

export function ReportCenter({ portal = false }: { portal?: boolean }) {
  const { user } = useAuth();
  const can = useCanAct();
  const manage = !portal && can("ai.publish");
  const root = portal ? "portal/reports/" : "reports/";
  const [rp, setRp] = useState(1);
  const [qp, setQp] = useState(1);
  const [vp, setVp] = useState(1);
  const reports = useSecurity<Page<Report>>(root + "?page=" + rp);
  const requests = useSecurity<Page<Request>>(root + "requests/?page=" + qp);
  const reviews = useSecurity<Page<Review>>(manage ? "ai/published/?page=" + vp : "");
  const action = useSecurityAction();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<Request | null>(null);
  const [decline, setDecline] = useState("");
  function respond(r: Request, status: string, extra: object = {}) {
    action.mutate(
      { path: "reports/requests/" + r.id + "/", method: "PATCH", data: { status, ...extra } },
      { onSuccess: () => setDecline("") },
    );
  }
  return (
    <section className={card + " space-y-4"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{portal ? "Your reports" : "Report requests"}</h2>
        {(manage || (portal && user?.role !== "admin")) && (
          <Button
            size="sm"
            onClick={() => {
              setTarget(null);
              setOpen(true);
            }}
          >
            {portal ? "Request a report" : "Generate report"}
          </Button>
        )}
      </div>
      {requests.isError ? (
        <p role="alert">Couldn’t load requests.</p>
      ) : (
        requests.data?.results.map((r) => (
          <div className="flex flex-wrap items-center gap-3 border-t py-3 text-sm" key={r.id}>
            <div className="min-w-40 flex-1">
              <p className="font-medium capitalize">
                {r.type} · {r.period}
              </p>
              <p className="text-muted-foreground">{r.note}</p>
            </div>
            <span className="rounded-md bg-muted px-2 py-1 capitalize">{r.status.replace("_", " ")}</span>
            {r.decline_reason}
            {manage && ["requested", "in_progress"].includes(r.status) && (
              <>
                {r.status === "requested" ? (
                  <Button size="sm" onClick={() => respond(r, "in_progress")}>
                    Start
                  </Button>
                ) : (
                  <>
                    <Button
                      size="sm"
                      onClick={() => {
                        setTarget(r);
                        setOpen(true);
                      }}
                    >
                      Generate
                    </Button>
                    {reports.data?.results
                      .filter((doc) => doc.type === r.type && doc.period === r.period)
                      .map((doc) => (
                        <Button key={doc.id} size="sm" onClick={() => respond(r, "delivered", { report_id: doc.id })}>
                          Deliver {doc.title}
                        </Button>
                      ))}
                  </>
                )}
                <Button size="sm" variant="outline" onClick={() => setDecline(r.id)}>
                  Decline
                </Button>
                {decline === r.id && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      respond(r, "declined", { decline_reason: new FormData(e.currentTarget).get("reason") });
                    }}
                  >
                    <input className={field} required name="reason" placeholder="Reason for the customer" />
                    <Button size="sm">Confirm decline</Button>
                  </form>
                )}
              </>
            )}
          </div>
        ))
      )}
      <Pager page={qp} setPage={setQp} data={requests.data} />
      <h3 className="font-medium">{portal ? "Shared reports" : "Generated reports"}</h3>
      {reports.isError ? (
        <p role="alert">Couldn’t load reports.</p>
      ) : reports.data?.results.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {portal ? "No reports shared yet." : "No reports generated yet."}
        </p>
      ) : (
        reports.data?.results.map((r) => (
          <div className="flex items-center justify-between gap-3 border-t py-3 text-sm" key={r.id}>
            <span>
              {r.title} · {r.period} · {r.type}
            </span>
            {portal ? (
              <Button
                size="sm"
                onClick={() => download(root + r.id + "/download/", "ires-" + r.id + ".docx", user?.customer_id)}
              >
                Download
              </Button>
            ) : r.shared ? (
              "Shared"
            ) : (
              manage && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => action.mutate({ path: "reports/" + r.id + "/share/" })}
                >
                  Share
                </Button>
              )
            )}
          </div>
        ))
      )}
      <Pager page={rp} setPage={setRp} data={reports.data} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{portal ? "Request a report" : "Generate from an approved review"}</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              action.mutate(
                { path: portal ? root + "requests/" : root, data: Object.fromEntries(new FormData(e.currentTarget)) },
                { onSuccess: () => setOpen(false) },
              );
            }}
          >
            <select className={field} aria-label="Report type" name="type" defaultValue={target?.type}>
              <option value="monthly">Monthly</option>
              <option value="executive">Executive</option>
            </select>
            <input
              type="month"
              aria-label="Report period"
              className={field}
              name="period"
              required
              defaultValue={target?.period}
            />
            {portal ? (
              <textarea className={field} name="note" maxLength={1000} placeholder="Optional note" />
            ) : (
              <>
                <select className={field} name="review_id" aria-label="Approved review" required defaultValue="">
                  <option value="">Choose a published review</option>
                  {reviews.data?.results.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title} · {v.created_at.slice(0, 10)}
                    </option>
                  ))}
                </select>
                <Pager page={vp} setPage={setVp} data={reviews.data} />
              </>
            )}
            <Button disabled={action.isPending}>{portal ? "Send request" : "Generate"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
