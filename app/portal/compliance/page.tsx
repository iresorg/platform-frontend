"use client";

import { useState } from "react";
import { FileBarChart, MonitorCheck } from "lucide-react";
import { RequirePermission } from "@/components/auth/require-permission";
import { EmptyState } from "@/components/shared/empty-state";
import { FrameworkScore } from "@/components/shared/framework-score";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePortalAssessmentsQuery, usePortalEndpointsQuery } from "@/lib/portal/queries";

function DeviceAssessments({ deviceId }: { deviceId: string }) {
  const [page, setPage] = useState(1);
  const { data, isPending, isError, refetch } = usePortalAssessmentsQuery(deviceId, page);

  if (isError) return (
    <EmptyState
      icon={FileBarChart}
      title="Assessment results are unavailable"
      description="Try again to check for results from this device."
      action={<Button variant="outline" onClick={() => void refetch()}>Try again</Button>}
    />
  );
  if (isPending) return <p role="status" className="text-sm text-muted-foreground">Loading device assessments…</p>;
  if (data.count === 0) return (
    <EmptyState
      icon={FileBarChart}
      title="No assessments for this device"
      description="Results will appear here after the device completes a configuration assessment."
    />
  );

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {data.results.map((policy) => (
          <FrameworkScore
            key={policy.id}
            name={policy.name}
            score={policy.score}
            passed={policy.passed}
            failed={policy.failed}
            notApplicable={policy.not_applicable}
            asOf={policy.assessed_at ? new Date(policy.assessed_at).toLocaleDateString(undefined, { dateStyle: "medium" }) : undefined}
          />
        ))}
      </div>
      {(page > 1 || data.count > data.page_size) && (
        <nav aria-label="Assessment pages" className="flex justify-between gap-2">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <Button variant="outline" disabled={page * data.page_size >= data.count} onClick={() => setPage(page + 1)}>Next</Button>
        </nav>
      )}
    </>
  );
}

function ComplianceContent() {
  const [deviceId, setDeviceId] = useState("");
  const { data: devices, isPending, isError, refetch } = usePortalEndpointsQuery();
  const selected = devices?.find((device) => device.id === deviceId) ?? devices?.[0];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl">Compliance</h1>
        <p className="text-sm text-muted-foreground">Configuration checks against security benchmarks for each enrolled device.</p>
      </div>
      {isPending && <p role="status" className="text-sm text-muted-foreground">Loading devices…</p>}
      {isError && (
        <EmptyState icon={MonitorCheck} title="Couldn’t load devices" action={<Button variant="outline" onClick={() => void refetch()}>Try again</Button>} />
      )}
      {!isPending && !isError && !selected && (
        <EmptyState icon={MonitorCheck} title="No enrolled devices" description="Device assessments will appear here once a device is enrolled and assessed." />
      )}
      {!isError && selected && (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="assessment-device">Device</Label>
            <Select value={selected.id} onValueChange={setDeviceId}>
              <SelectTrigger id="assessment-device" className="w-full max-w-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                {devices?.map((device) => (
                  <SelectItem key={device.id} value={device.id}>
                    {device.name}{device.branch_label ? " · " + device.branch_label : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DeviceAssessments key={selected.id} deviceId={selected.id} />
        </>
      )}
    </div>
  );
}

export default function PortalCompliancePage() {
  return <RequirePermission code="reports.view"><ComplianceContent /></RequirePermission>;
}
