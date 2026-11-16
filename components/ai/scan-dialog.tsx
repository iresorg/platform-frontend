"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { AiScan, AiScanCadence, AiScanPayload, AiScanRun, AiScanType, AiWeekday } from "@/lib/ai/types";
import { useMockCreateScanMutation, useMockUpdateScanMutation } from "@/lib/mocks/ai";
import { useMockAssetsQuery } from "@/lib/mocks/assets";

const WEEKDAYS: { value: AiWeekday; label: string }[] = [
  { value: "mon", label: "Monday" },
  { value: "tue", label: "Tuesday" },
  { value: "wed", label: "Wednesday" },
  { value: "thu", label: "Thursday" },
  { value: "fri", label: "Friday" },
  { value: "sat", label: "Saturday" },
  { value: "sun", label: "Sunday" },
];

type RunMode = AiScanRun["mode"];

// <input type="datetime-local"> wants local time without a zone.
function toLocalInput(iso: string) {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

interface FormState {
  type: AiScanType;
  name: string;
  assets: string[];
  mode: RunMode;
  at: string;
  cadence: AiScanCadence;
  time: string;
  weekday: AiWeekday;
  monthDay: number;
  everyDays: number;
}

function initialState(scan: AiScan | null): FormState {
  const base: FormState = {
    type: "scan",
    name: "",
    assets: [],
    mode: "now",
    at: toLocalInput(new Date(Date.now() + 3_600_000).toISOString()),
    cadence: "weekly",
    time: "02:00",
    weekday: "sun",
    monthDay: 1,
    everyDays: 3,
  };
  if (!scan) return base;
  const run = scan.run;
  return {
    ...base,
    type: scan.type,
    name: scan.name,
    assets: scan.assets,
    mode: run.mode,
    ...(run.mode === "once" ? { at: toLocalInput(run.at) } : {}),
    ...(run.mode === "recurring"
      ? {
          cadence: run.cadence,
          time: run.time,
          ...(run.cadence === "custom" ? { everyDays: run.every_days } : {}),
          ...(run.cadence === "weekly" && typeof run.day === "string" ? { weekday: run.day } : {}),
          ...(run.cadence === "monthly" && typeof run.day === "number" ? { monthDay: run.day } : {}),
        }
      : {}),
  };
}

function toRun(f: FormState): AiScanRun {
  if (f.mode === "now") return { mode: "now" };
  if (f.mode === "once") return { mode: "once", at: new Date(f.at).toISOString() };
  if (f.cadence === "custom") return { mode: "recurring", cadence: "custom", time: f.time, every_days: f.everyDays };
  if (f.cadence === "weekly") return { mode: "recurring", cadence: "weekly", time: f.time, day: f.weekday };
  if (f.cadence === "monthly") return { mode: "recurring", cadence: "monthly", time: f.time, day: f.monthDay };
  return { mode: "recurring", cadence: "daily", time: f.time };
}

function ScanForm({ scan, onDone }: { scan: AiScan | null; onDone: () => void }) {
  const { user } = useAuth();
  const [form, setForm] = useState(() => initialState(scan));
  const [error, setError] = useState<string | null>(null);
  const { data: assets, isLoading: assetsLoading } = useMockAssetsQuery();
  const create = useMockCreateScanMutation();
  const update = useMockUpdateScanMutation();
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!form.name.trim()) return setError("Give the scan a name.");
    if (form.assets.length === 0) return setError("Pick at least one asset.");
    if (form.mode === "once" && Date.parse(form.at) <= Date.now()) return setError("Pick a time in the future.");
    setError(null);
    const payload: AiScanPayload = { type: form.type, name: form.name.trim(), assets: form.assets, run: toRun(form) };
    try {
      if (scan) {
        await update.mutateAsync({ jobId: scan.job_id, payload });
        toast.success("Scan updated.");
      } else {
        const res = await create.mutateAsync({ payload, createdBy: user.email });
        toast.success(res.status === "scheduled" ? "Scan scheduled." : "Scan started.");
      }
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the scan.");
    }
  }

  const pending = create.isPending || update.isPending;

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-2">
        <Label id="scan-type-label">Type</Label>
        <RadioGroup value={form.type} onValueChange={(v) => set("type", v as AiScanType)} aria-labelledby="scan-type-label" className="flex gap-5">
          <div className="flex items-center gap-2">
            <RadioGroupItem value="scan" id="scan-type-scan" />
            <Label htmlFor="scan-type-scan" className="font-normal">Scan</Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem value="investigate" id="scan-type-investigate" />
            <Label htmlFor="scan-type-investigate" className="font-normal">Investigate</Label>
          </div>
        </RadioGroup>
        <p className="text-xs text-muted-foreground">
          {form.type === "scan"
            ? "An authorised, non-destructive scan of each asset."
            : "Traces activity across the assets to explain what happened."}
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="scan-name">Name</Label>
        <Input id="scan-name" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Meridian VI weekly external" />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label id="scan-assets-label">Assets {form.assets.length > 0 && <span className="font-normal text-muted-foreground">({form.assets.length} selected)</span>}</Label>
        <div role="group" aria-labelledby="scan-assets-label" className="grid max-h-40 grid-cols-1 gap-1 overflow-y-auto rounded-md border border-border p-2 sm:grid-cols-2">
          {assetsLoading && <p className="text-sm text-muted-foreground">Loading assets...</p>}
          {assets?.map((a) => (
            <label key={a.id} htmlFor={`scan-asset-${a.id}`} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-muted">
              <input
                id={`scan-asset-${a.id}`}
                type="checkbox"
                className="size-4 accent-primary"
                checked={form.assets.includes(a.hostname)}
                onChange={(e) =>
                  set("assets", e.target.checked ? [...form.assets, a.hostname] : form.assets.filter((h) => h !== a.hostname))
                }
              />
              <span className="font-mono text-xs">{a.hostname}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label id="scan-run-label">Run</Label>
        <RadioGroup value={form.mode} onValueChange={(v) => set("mode", v as RunMode)} aria-labelledby="scan-run-label" className="flex flex-wrap gap-x-5 gap-y-2">
          {([["now", "Run now"], ["once", "Once, at a set time"], ["recurring", "Recurring"]] as const).map(([value, label]) => (
            <div key={value} className="flex items-center gap-2">
              <RadioGroupItem value={value} id={`scan-run-${value}`} />
              <Label htmlFor={`scan-run-${value}`} className="font-normal">{label}</Label>
            </div>
          ))}
        </RadioGroup>

        {form.mode === "once" && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="scan-at" className="text-xs text-muted-foreground">Date and time</Label>
            <Input id="scan-at" type="datetime-local" value={form.at} onChange={(e) => set("at", e.target.value)} className="w-fit" />
          </div>
        )}

        {form.mode === "recurring" && (
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="scan-cadence" className="text-xs text-muted-foreground">Repeat</Label>
              <Select value={form.cadence} onValueChange={(v) => set("cadence", v as AiScanCadence)}>
                <SelectTrigger id="scan-cadence" size="sm" className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.cadence === "weekly" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="scan-weekday" className="text-xs text-muted-foreground">On</Label>
                <Select value={form.weekday} onValueChange={(v) => set("weekday", v as AiWeekday)}>
                  <SelectTrigger id="scan-weekday" size="sm" className="w-32"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {WEEKDAYS.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            {form.cadence === "monthly" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="scan-monthday" className="text-xs text-muted-foreground">Day of month</Label>
                <Input id="scan-monthday" type="number" min={1} max={28} value={form.monthDay} onChange={(e) => set("monthDay", Math.min(28, Math.max(1, Number(e.target.value) || 1)))} className="w-20" />
              </div>
            )}
            {form.cadence === "custom" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="scan-every" className="text-xs text-muted-foreground">Every (days)</Label>
                <Input id="scan-every" type="number" min={1} max={365} value={form.everyDays} onChange={(e) => set("everyDays", Math.min(365, Math.max(1, Number(e.target.value) || 1)))} className="w-20" />
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="scan-time" className="text-xs text-muted-foreground">At</Label>
              <Input id="scan-time" type="time" value={form.time} onChange={(e) => set("time", e.target.value)} className="w-28" />
            </div>
          </div>
        )}
      </div>

      {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : scan ? "Save changes" : "Create scan"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// Create scan, or edit one that hasn't started. `scan` null means create.
export function ScanDialog({ open, scan, onOpenChange }: { open: boolean; scan: AiScan | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{scan ? "Edit scan" : "Create scan"}</DialogTitle>
          <DialogDescription>
            Scans and investigations run on the iRES AI worker. Results come back here for review before anything reaches a tenant.
          </DialogDescription>
        </DialogHeader>
        {open && <ScanForm key={scan?.job_id ?? "new"} scan={scan} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
