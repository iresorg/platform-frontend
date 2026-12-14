"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { StaffRoleDialog } from "@/components/team/staff-role-dialog";
import { Button } from "@/components/ui/button";
import { ColorBadge } from "@/components/ui/color-badge";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useStaffRoleMutation, useStaffRolesQuery } from "@/lib/staff/queries";
import type { StaffRole } from "@/lib/staff/types";

const actions = {
  suspend: { label: "Suspend", description: "Staff keep this role but lose the access it grants. You can resume it later." },
  resume: { label: "Resume", description: "Staff assigned to this role regain its permissions." },
  delete: { label: "Delete", description: "This permanently deletes the role. Reassign anyone who still holds it first." },
};

type Selection =
  | { action: "create" }
  | { action: "edit"; role: StaffRole }
  | { action: keyof typeof actions; role: StaffRole };

export function StaffRolesPanel() {
  const roles = useStaffRolesQuery();
  const change = useStaffRoleMutation();
  const [selection, setSelection] = useState<Selection | null>(null);

  function close() {
    change.reset();
    setSelection(null);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Manage permissions for iRES staff across their assigned clients.</p>
        <Button disabled={!roles.isSuccess} onClick={() => setSelection({ action: "create" })}>
          <Plus aria-hidden="true" />Create staff role
        </Button>
      </div>
      {roles.isLoading && <Skeleton className="h-28 w-full rounded-xl" />}
      {roles.isError && (
        <p role="alert" className="text-sm text-destructive">
          Couldn&rsquo;t load staff roles. <button className="underline" onClick={() => void roles.refetch()}>Retry</button>
        </p>
      )}
      {roles.isSuccess && !roles.data.length && <p className="text-sm text-muted-foreground">No staff roles available.</p>}
      {roles.isSuccess && roles.data.map((role) => (
        <article key={role.id} className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading font-bold break-all">{role.name}</h3>
              <ColorBadge tone={role.is_system ? "slate" : "blue"} variant="outline">{role.is_system ? "Built-in" : "Custom"}</ColorBadge>
              {role.is_suspended && <ColorBadge tone="amber">Suspended</ColorBadge>}
            </div>
            <div className="flex flex-wrap gap-2">
              {!role.is_system && <Button variant="outline" size="sm" onClick={() => setSelection({ action: "edit", role })}>Edit</Button>}
              {role.tier !== "admin" && (
                <Button variant="outline" size="sm" onClick={() => setSelection({ action: role.is_suspended ? "resume" : "suspend", role })}>
                  {role.is_suspended ? "Resume" : "Suspend"}
                </Button>
              )}
              {!role.is_system && <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setSelection({ action: "delete", role })}>Delete</Button>}
            </div>
          </div>
          <details className="mt-2 text-sm text-muted-foreground">
            <summary className="w-fit cursor-pointer">{role.permissions.length} {role.permissions.length === 1 ? "permission" : "permissions"}</summary>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {role.permissions.map((code) => <li key={code} className="rounded-md bg-muted px-2 py-1 font-mono text-xs">{code}</li>)}
            </ul>
          </details>
        </article>
      ))}
      {selection && (selection.action === "create" || selection.action === "edit" ? (
        <StaffRoleDialog role={selection.action === "edit" ? selection.role : undefined} onClose={close} />
      ) : (
        <Dialog open onOpenChange={(open) => !open && !change.isPending && close()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="break-words">{actions[selection.action].label} {selection.role.name}?</DialogTitle>
              <DialogDescription>{actions[selection.action].description}</DialogDescription>
            </DialogHeader>
            {change.error && <p role="alert" className="text-destructive">{change.error.message}</p>}
            <DialogFooter>
              <Button variant="outline" disabled={change.isPending} onClick={close}>Cancel</Button>
              <Button variant={selection.action === "resume" ? "default" : "destructive"} disabled={change.isPending}
                onClick={() => change.mutate({ action: selection.action, id: selection.role.id }, {
                  onSuccess: () => {
                    toast.success(selection.action === "delete" ? "Staff role deleted." : "Staff role updated.");
                    close();
                  },
                })}>
                {change.isPending ? "Saving…" : actions[selection.action].label}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ))}
    </div>
  );
}
