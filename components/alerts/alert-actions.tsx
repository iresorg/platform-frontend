"use client";

import { useState } from "react";
import { CheckCircle2, Eye, Radar, XCircle } from "lucide-react";
import { toast } from "sonner";
import { EscalateDialog } from "@/components/alerts/escalate-dialog";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCan, useCanAct } from "@/hooks/use-can";
import { useTriageAlertMutation } from "@/lib/alerts/queries";
import { ruleLevelToIncidentSeverity } from "@/lib/alerts/severity";
import type { AlertDetail } from "@/lib/alerts/types";
import { useMockAiSummaryQuery, useMockScanTargetMutation } from "@/lib/mocks/ai";

// Until the backend exposes each alert's risk threshold, Wazuh level 10
// and above (high and critical) counts as over it.
export function alertCrossesThreshold(alert: Pick<AlertDetail, "rule_level">): boolean {
  return alert.rule_level >= 10;
}

interface TriageAction {
  status: string;
  label: string;
  title: string;
  description: string;
  done: string;
  notesRequired: boolean;
  icon: React.ElementType;
}

// One entry per status the backend reports for alerts, except IN_PROGRESS,
// which Start scan sets. Resolve/dismiss close an alert out, so they
// require a note; the others don't.
const TRIAGE_ACTIONS: TriageAction[] = [
  {
    status: "ACKNOWLEDGED",
    label: "Acknowledge",
    title: "Acknowledge alert",
    description: "Lets the team know you've seen this and it's being looked at.",
    done: "Alert acknowledged.",
    notesRequired: false,
    icon: Eye,
  },
  {
    status: "RESOLVED",
    label: "Resolve",
    title: "Resolve alert",
    description: "Record what you found and what was done.",
    done: "Alert resolved.",
    notesRequired: true,
    icon: CheckCircle2,
  },
  {
    status: "DISMISSED",
    label: "Dismiss",
    title: "Dismiss alert",
    description: "Use for false positives or expected activity. Say why.",
    done: "Alert dismissed.",
    notesRequired: true,
    icon: XCircle,
  },
];

function TriageActionDialog({
  alertId,
  action,
  onClose,
}: {
  alertId: string;
  action: TriageAction | null;
  onClose: () => void;
}) {
  const [notes, setNotes] = useState("");
  const mutation = useTriageAlertMutation();

  function close() {
    setNotes("");
    onClose();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!action) return;
    try {
      await mutation.mutateAsync({
        id: alertId,
        payload: { status: action.status, notes: notes.trim() },
      });
      toast.success(action.done);
      close();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update this alert.");
    }
  }

  return (
    <Dialog open={Boolean(action)} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{action?.title}</DialogTitle>
          <DialogDescription>{action?.description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="triage-action-notes">
              Notes {action?.notesRequired ? "" : "(optional)"}
            </Label>
            <Textarea
              id="triage-action-notes"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What you found and what you did."
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={mutation.isPending || (action?.notesRequired && !notes.trim())}
            >
              {mutation.isPending ? "Saving..." : action?.label}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function stringField(obj: Record<string, unknown> | null, key: string): string | undefined {
  const value = obj?.[key];
  return typeof value === "string" && value ? value : undefined;
}

// Starts an iRES AI scan of the alert's asset, shown whatever the threshold.
// It also marks the alert in progress, as Start investigating did.
function StartScanButton({ alert }: { alert: AlertDetail }) {
  const { user } = useAuth();
  const canAct = useCanAct();
  const target = { kind: "alert" as const, id: alert.id };
  const { data: summary } = useMockAiSummaryQuery(target, alertCrossesThreshold(alert));
  const scan = useMockScanTargetMutation();
  const triage = useTriageAlertMutation();
  const busy = summary?.status === "running" || summary?.status === "queued";

  async function start() {
    if (!user || !alert.agent_name) return;
    try {
      await scan.mutateAsync({ target, asset: alert.agent_name, label: alert.rule_description, createdBy: user.email });
      toast.success(`Scan of ${alert.agent_name} started. Results appear in the Triage card.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't start the scan.");
      return;
    }
    if (canAct("alerts.update") && alert.status.toUpperCase() !== "IN_PROGRESS") {
      triage.mutate(
        { id: alert.id, payload: { status: "IN_PROGRESS", notes: "iRES AI scan started." } },
        { onError: (err) => toast.error(err instanceof Error ? err.message : "Scan started, but the alert couldn't be marked in progress.") }
      );
    }
  }

  return (
    <Button onClick={() => void start()} disabled={busy || scan.isPending || !alert.agent_name}>
      <Radar aria-hidden="true" />
      {busy ? "Scanning..." : "Start scan"}
    </Button>
  );
}

export function AlertActions({ alert }: { alert: AlertDetail }) {
  const can = useCan();
  const [active, setActive] = useState<TriageAction | null>(null);
  const current = alert.status.toUpperCase();
  const canAct = useCanAct();

  const contextTitle = stringField(alert.threat_context, "title");
  const contextFile = stringField(alert.threat_context, "file");
  const escalationDescription = [
    contextTitle ?? alert.rule_description,
    contextFile ? `File: ${contextFile}` : null,
    `Rule ${alert.rule_id} (level ${alert.rule_level}) on ${alert.agent_name} (${alert.agent_ip}).`,
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Alert actions">
        {can("ai.view") && <StartScanButton alert={alert} />}
        {canAct("alerts.update") && TRIAGE_ACTIONS.filter((a) => a.status !== current).map((a) => {
          const Icon = a.icon;
          return (
            <Button key={a.status} variant="outline" onClick={() => setActive(a)}>
              <Icon aria-hidden="true" />
              {a.label}
            </Button>
          );
        })}
        {canAct("incidents.create") && (
          <EscalateDialog
            alertId={alert.id}
            defaultTitle={alert.rule_description}
            defaultSeverity={ruleLevelToIncidentSeverity(alert.rule_level)}
            defaultDescription={escalationDescription}
          />
        )}
      </div>
      <TriageActionDialog alertId={alert.id} action={active} onClose={() => setActive(null)} />
    </>
  );
}
