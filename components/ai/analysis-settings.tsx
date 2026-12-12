"use client";
import { useSecurity, useSecurityAction } from "@/lib/security";
import { Button } from "@/components/ui/button";
import { card, field } from "./report-center";

export function AnalysisSettings() {
  const thresholds = useSecurity<{ severity: string; value: number }[]>("ai/thresholds/");
  const save = useSecurityAction();
  return (
    <details className={card}>
      <summary className="cursor-pointer font-medium">Automatic analysis and completed assessments</summary>
      <div className="mt-4 space-y-4">
        <p className="text-sm text-muted-foreground">
          Choose the minimum risk level to analyse new alerts and cases for this client. Clear a threshold to turn it
          off.
        </p>
        {thresholds.isError ? (
          <p role="alert">Settings unavailable.</p>
        ) : (
          thresholds.data && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((severity) => {
                const current = thresholds.data.find((row) => row.severity === severity)?.value;
                return (
                  <form
                    key={severity + current}
                    className="flex items-end gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const value = new FormData(e.currentTarget).get("value");
                      save.mutate({
                        path: "ai/thresholds/",
                        method: "PUT",
                        data: { severity, value: value ? Number(value) : null },
                      });
                    }}
                  >
                    <label className="grid gap-2 text-xs">
                      {severity}
                      <input
                        className={field + " w-full"}
                        name="value"
                        type="number"
                        min="0"
                        max="100"
                        defaultValue={current}
                        placeholder="Off"
                      />
                    </label>
                    <Button size="sm" variant="outline" disabled={save.isPending}>
                      Save
                    </Button>
                  </form>
                );
              })}
            </div>
          )
        )}
        <form
          className="flex flex-wrap items-center gap-2 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            save.mutate(
              { path: "ai/evidence/", data: { job_id: new FormData(form).get("job_id") } },
              { onSuccess: () => form.reset() },
            );
          }}
        >
          <input
            aria-label="Completed assessment ID"
            className={field}
            name="job_id"
            required
            maxLength={128}
            placeholder="Completed assessment ID"
          />
          <Button size="sm" disabled={save.isPending}>
            Import for review
          </Button>
        </form>
      </div>
    </details>
  );
}
