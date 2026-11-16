"use client";

import { RequirePermission } from "@/components/auth/require-permission";

import { useState } from "react";
import { FileBarChart, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { FileDownload } from "@/components/shared/file-download";
import { MockDataBanner } from "@/components/shared/mock-data-banner";
import { MockGate } from "@/components/shared/mock-gate";
import { Button } from "@/components/ui/button";
import { ColorBadge } from "@/components/ui/color-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { REPORT_TYPE_LABEL, mockDownloadReport, useMockReportsQuery, useMockRequestReportMutation } from "@/lib/mocks/reports";

// Asks the security team for a report; it shows here as Requested until
// they generate it.
function RequestReport() {
  const { user } = useAuth();
  const request = useMockRequestReportMutation();
  const [type, setType] = useState<"monthly" | "executive">("monthly");
  const [period, setPeriod] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !period.trim()) return;
    try {
      await request.mutateAsync({ type, period: period.trim(), requestedBy: user.email });
      toast.success("Report requested. Your security team has been told.");
      setPeriod("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't request the report.");
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="request-type">Report</Label>
        <Select value={type} onValueChange={(v) => setType(v as "monthly" | "executive")}>
          <SelectTrigger id="request-type" size="sm" className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="monthly">Monthly</SelectItem>
            <SelectItem value="executive">Executive</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="request-period">Period</Label>
        <Input id="request-period" value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="November 2026" className="h-8 w-44" />
      </div>
      <Button size="sm" type="submit" disabled={!period.trim() || request.isPending}>
        {request.isPending ? "Requesting..." : "Request a report"}
      </Button>
    </form>
  );
}

export default function PortalReportsPage() {
  const { data: reports, isLoading } = useMockReportsQuery();

  return (
    <RequirePermission code="portal.report.read">
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl">Reports</h1>
        <p className="text-sm text-muted-foreground">Monthly and executive summaries prepared by your security team.</p>
      </div>

      <MockGate>
      <MockDataBanner endpoint="GET/POST /portal/reports" />
      <RequestReport />

      {!isLoading && reports?.length === 0 ? (
        <section className="rounded-xl border border-border bg-card shadow-sm">
          <EmptyState icon={FileBarChart} title="No reports yet" description="Your first report will appear here once it's ready." />
        </section>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className="flex flex-col divide-y divide-border">
            {reports?.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="text-sm font-medium">{REPORT_TYPE_LABEL[r.type]} report — {r.period}</p>
                  <p className="text-xs text-muted-foreground">
                    {r.generated_at ? new Date(r.generated_at).toLocaleDateString(undefined, { dateStyle: "medium" }) : r.status === "requested" ? "Waiting for your security team" : "Preparing..."}
                  </p>
                </div>
                {r.status === "ready" ? (
                  <FileDownload filename={`${r.type}-${r.period.replace(/\s+/g, "-")}.txt`} fetchBlob={() => mockDownloadReport(r)} />
                ) : r.status === "requested" ? (
                  <ColorBadge tone="blue" variant="outline">Requested</ColorBadge>
                ) : (
                  <ColorBadge tone="amber">
                    <Loader2 className="mr-1 size-3 animate-spin" aria-hidden="true" /> Preparing
                  </ColorBadge>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      </MockGate>
    </div>
    </RequirePermission>
  );
}
