"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fetchStaffTenants } from "@/lib/staff/api";
import { useResendStaffInviteMutation, useUpdateStaffMutation } from "@/lib/staff/queries";
import { assignedRole, canResendInvite, roleAssignment } from "@/lib/staff/roles";
import type { StaffRole, StaffUser } from "@/lib/staff/types";

export function StaffAccessDialog({ member, roles, onClose }: {
  member: StaffUser;
  roles: StaffRole[];
  onClose: () => void;
}) {
  const [roleId, setRoleId] = useState("");
  const [pending, setPending] = useState(false);
  const update = useUpdateStaffMutation();
  const resend = useResendStaffInviteMutation();
  const invited = member.status === "invited";
  const current = assignedRole(member, roles);
  const available = roles.filter((role) => !role.is_suspended && role.id !== current?.id);
  const selected = available.find((role) => role.id === roleId);
  const ready = invited ? canResendInvite(member, current) : !!selected;

  async function confirm() {
    if (pending || !ready) return;
    setPending(true);
    try {
      if (invited) {
        await resend.mutateAsync(member.id);
        toast.success(`New invitation created for ${member.email}.`);
      } else if (selected) {
        const tenants = await fetchStaffTenants(member.id);
        await update.mutateAsync({ userId: member.id, payload: roleAssignment(member, selected, tenants) });
        toast.success(`Updated the staff role for ${member.email}.`);
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t update staff access.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{invited ? "Resend invitation?" : "Change staff role"}</DialogTitle>
          <DialogDescription>
            {invited ? `Email a new 72-hour link to ${member.email}? The previous link will stop working.` :
              `Replace ${member.role_name} for ${member.email} across their assigned clients.`}
          </DialogDescription>
        </DialogHeader>
        {!invited && (
          <div className="grid gap-2">
            <Label id="new-role-label">New staff role</Label>
            <Select value={roleId} onValueChange={setRoleId} disabled={pending}>
              <SelectTrigger aria-labelledby="new-role-label" className="w-full">
                <SelectValue placeholder="Choose a staff role" />
              </SelectTrigger>
              <SelectContent>
                {available.map((role) => <SelectItem key={role.id} value={role.id}>{role.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {selected?.tier === "admin" && <p className="text-sm text-destructive">This grants administrator access across all clients.</p>}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>Cancel</Button>
          <Button disabled={pending || !ready} onClick={confirm}>{pending ? "Submitting…" : invited ? "Resend invitation" : "Save role"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
