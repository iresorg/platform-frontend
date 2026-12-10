"use client";

import { useState } from "react";
import { FileBarChart } from "lucide-react";
import { RequirePermission } from "@/components/auth/require-permission";
import { EmptyState } from "@/components/shared/empty-state";
import { FileDownload } from "@/components/shared/file-download";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CUSTOMER_STATUS_LABEL } from "@/lib/portal/format";
import { usePortalReportQuery } from "@/lib/portal/queries";
import type { PortalReportType } from "@/lib/portal/types";

function ReportsContent() {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [period, setPeriod] = useState(currentMonth);
  const [type, setType] = useState<PortalReportType>("monthly");
  const validPeriod = /^\d{4}-(0[1-9]|1[0-2])$/.test(period) && period <= currentMonth;
  const { data, isPending, isError, refetch } = usePortalReportQuery(type, validPeriod ? period : "");
  const metrics = data ? [
    { label: "Incidents opened", count: data.opened },
    { label: "Incidents resolved", count: data.resolved },
    { label: "Actions confirmed", count: data.actions_confirmed },
  ] : [];
  const statusCounts = data?.current_status ?? [];

  async function downloadReport() {
    if (!data) throw new Error("This report isn't ready to download yet.");
    const rows = [
      ["Period (UTC)", data.period], ["Report type", data.report_type], ["Metric", "Count"],
      ...metrics.map(({ label, count }) => [label, count]),
      ...statusCounts.map(({ status, count }) => ["Current incident status " + status, count]),
    ];
    return new Blob([rows.map((row) => row.join(",")).join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl">Reports</h1>
        <p className="text-sm text-muted-foreground">Incident activity and confirmed actions for the selected month in UTC.</p>
      </div>
      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="report-type">Report</Label>
          <Select value={type} onValueChange={(value: string) => setType(value as PortalReportType)}>
            <SelectTrigger id="report-type" className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="executive">Executive</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="report-period">Month</Label>
          <Input id="report-period" type="month" value={period} max={currentMonth} onChange={(event) => setPeriod(event.target.value)} />
        </div>
        {data && <FileDownload filename={data.report_type + "-" + data.period + ".csv"} fetchBlob={downloadReport} label="Download CSV" />}
      </div>
      {!validPeriod && <p className="text-sm text-muted-foreground">Choose a current or past month.</p>}
      {validPeriod && isPending && <p role="status" className="text-sm text-muted-foreground">Loading report…</p>}
      {isError && <EmptyState icon={FileBarChart} title="Couldn’t load the report" action={<Button variant="outline" onClick={() => void refetch()}>Try again</Button>} />}
      {data && (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            {metrics.map(({ label, count }) => (
              <div key={label} className="rounded-xl border border-border bg-card p-4">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
          {statusCounts.length > 0 && (
            <section className="rounded-xl border border-border bg-card p-4">
              <h2 className="font-heading font-bold">Current status of incidents opened that month</h2>
              <dl className="mt-3 flex flex-col divide-y divide-border">
                {statusCounts.map(({ status, count }) => (
                  <div key={status} className="flex justify-between gap-4 py-2 text-sm">
                    <dt>{CUSTOMER_STATUS_LABEL[status]}</dt>
                    <dd className="tabular-nums">{count}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default function PortalReportsPage() {
  return <RequirePermission code="reports.view"><ReportsContent /></RequirePermission>;
}
