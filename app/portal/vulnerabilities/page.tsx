"use client";
import { useState } from "react";
import { useSecurity, type Update, type Exposure, type Page } from "@/lib/security";
import { Pager, card } from "@/components/ai/report-center";
import { ReviewContent } from "@/components/ai/review-content";
import { Posture, Trend, Severity } from "@/components/exposure/charts";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function YourExposure() {
  const [page, setPage] = useState(1);
  const [id, select] = useState("");
  const summary = useSecurity<Exposure>("portal/vulnerabilities/summary/");
  const list = useSecurity<Page<Update>>("portal/findings/?page=" + page);
  const detail = useSecurity<Update>(id ? "portal/findings/" + id + "/" : "");
  const data = summary.data;
  if (summary.isError || list.isError) return <p role="alert">Couldn’t load your exposure.</p>;
  if (!data) return <p>Loading device updates…</p>;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl">Your exposure</h1>
      <section className={card + " flex flex-wrap items-center gap-6"}>
        <Posture value={data.posture} />
        <div>
          <strong className="block text-xl">{data.devices}</strong>Devices needing updates
        </div>
        {data.bands.map((b) => (
          <div key={b.band}>
            <strong className="block text-xl">{b.count}</strong>
            {{ "7d": "7 days", "30d": "30 days", next: "Next update cycle" }[b.band] ?? "Under review"}
          </div>
        ))}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card}>
          <h2 className="mb-3 font-semibold">Fix these first</h2>
          {!data.open && <p>No updates outstanding.</p>}
          {data.fix_first.map((row) => (
            <button
              key={row.id}
              className="block w-full border-t py-3 text-left text-sm hover:text-primary"
              onClick={() => select(row.id)}
            >
              Update {row.package || "software"} on <strong>{row.device}</strong>
              {row.deadline && " by " + row.deadline.slice(0, 10)}
            </button>
          ))}
        </section>
        <Trend data={data} portal />
      </div>
      <section className={card}>
        <h2 className="mb-3 font-semibold">Device updates</h2>
        {list.data?.results.map((row) => (
          <button
            key={row.id}
            className="flex w-full flex-wrap items-center justify-between gap-3 border-t py-3 text-left text-sm"
            onClick={() => select(row.id)}
          >
            <span>
              {row.device} · {row.package} {row.version}
            </span>
            <Severity value={row.severity} />
            <span>{row.deadline?.slice(0, 10) ?? "Under review"}</span>
          </button>
        ))}
        <Pager page={page} setPage={setPage} data={list.data} />
      </section>
      <Dialog open={!!id} onOpenChange={(open) => !open && select("")}>
        <DialogContent className="max-h-[85vh] overflow-auto">
          <DialogHeader>
            <DialogTitle>
              {detail.data?.device} · {detail.data?.package}
            </DialogTitle>
          </DialogHeader>
          {detail.isError ? (
            "Couldn’t load this update."
          ) : detail.data ? (
            <>
              <p>
                {detail.data.cve} · {detail.data.severity}
              </p>
              <p className="text-sm">{detail.data.description}</p>
              {detail.data.ires_ai_guidance && <ReviewContent review={detail.data.ires_ai_guidance} />}
            </>
          ) : (
            "Loading…"
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
