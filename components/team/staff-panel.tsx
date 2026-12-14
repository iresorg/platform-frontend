"use client";

import { useState } from "react";
import { Building2, Mail, MoreHorizontal, Shield, UserCheck, UserX } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { StaffAccessDialog } from "@/components/team/staff-access-dialog";
import { InviteStaffDialog } from "@/components/team/invite-staff-dialog";
import { ManageClientsDialog } from "@/components/team/manage-clients-dialog";
import { Button } from "@/components/ui/button";
import { ColorBadge } from "@/components/ui/color-badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDisableStaffMutation, useStaffQuery, useStaffRolesQuery, useUpdateStaffMutation } from "@/lib/staff/queries";
import { assignedRole, canResendInvite } from "@/lib/staff/roles";
import { customerTenants } from "@/lib/tenants/queries";
import type { StaffUser } from "@/lib/staff/types";

const HEAD = "bg-muted/50 text-xs font-bold tracking-wide text-muted-foreground uppercase";

const STATUS_TONE: Record<string, "blue" | "emerald" | "slate"> = {
  invited: "blue",
  active: "emerald",
  disabled: "slate",
};

function DisableStaffDialog({ member, onOpenChange }: { member: StaffUser | null; onOpenChange: (o: boolean) => void }) {
  const disable = useDisableStaffMutation();

  async function confirm() {
    if (!member) return;
    try {
      await disable.mutateAsync(member.id);
      toast.success(`${member.name || member.email} disabled.`);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't disable this account.");
    }
  }

  return (
    <Dialog open={Boolean(member)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Disable {member?.name || member?.email}?</DialogTitle>
          <DialogDescription>They&rsquo;ll lose access to the analyst workspace until re-enabled.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" variant="destructive" disabled={disable.isPending} onClick={() => void confirm()}>
            {disable.isPending ? "Disabling..." : "Disable"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Platform-wide staff list, independent of any tenant.
export function StaffPanel() {
  const { user } = useAuth();
  const { data: staff, isLoading, isError, error } = useStaffQuery();
  const update = useUpdateStaffMutation();
  const [disableTarget, setDisableTarget] = useState<StaffUser | null>(null);
  const [clientsTarget, setClientsTarget] = useState<StaffUser | null>(null);

  const roleQuery = useStaffRolesQuery();
  const roles = roleQuery.isSuccess ? roleQuery.data : [];
  const [accessTarget, setAccessTarget] = useState<StaffUser | null>(null);

  async function enable(member: StaffUser) {
    try {
      await update.mutateAsync({ userId: member.id, payload: { is_active: true } });
      toast.success(`${member.name || member.email} re-enabled.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't re-enable this account.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-muted-foreground">
          {roleQuery.isError ? (
            <p role="alert" className="text-destructive">
              Staff roles unavailable. <button className="underline" onClick={() => void roleQuery.refetch()}>Retry</button>
            </p>
          ) : roleQuery.isLoading ? "Loading staff roles…" : !roles.some((r) => !r.is_suspended) ?
            "No active staff roles. Check Staff roles before inviting staff." : "Manage iRES staff and their assigned clients."}
        </div>
        <InviteStaffDialog roles={roles} />
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className={HEAD}>Staff member</TableHead>
                <TableHead className={HEAD}>Staff role</TableHead>
                <TableHead className={HEAD}>Clients</TableHead>
                <TableHead className={HEAD}>Status</TableHead>
                <TableHead className={HEAD}>Added</TableHead>
                <TableHead className={`${HEAD} w-10`} />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-10 w-full" />
                  </TableCell>
                </TableRow>
              )}
              {isError && (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-sm text-destructive">
                    Couldn&rsquo;t load staff{error instanceof Error ? `: ${error.message}` : "."}
                  </TableCell>
                </TableRow>
              )}
              {staff?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-sm text-muted-foreground">
                    No staff yet.
                  </TableCell>
                </TableRow>
              )}
              {staff?.map((member) => {
                const isYou = member.id === user?.id;
                const status = member.status.toLowerCase();
                const role = assignedRole(member, roles);
                const clients = customerTenants(member.assigned_tenants ?? []);
                return (
                  <TableRow key={member.id}>
                    <TableCell>
                      <p className="flex items-center gap-2 font-medium">
                        {member.name || member.email}
                        {isYou && <ColorBadge tone="blue" variant="outline">You</ColorBadge>}
                      </p>
                      <p className="text-xs text-muted-foreground">{member.email}</p>
                    </TableCell>
                    <TableCell className="max-w-64 text-sm whitespace-normal break-words">
                      {role?.name ?? member.role_name}
                      {role?.is_suspended && <ColorBadge tone="amber" className="ml-2">Role suspended</ColorBadge>}
                    </TableCell>
                    <TableCell className="max-w-56 min-w-40 text-sm whitespace-normal break-words text-muted-foreground">
                      {clients.length
                        ? clients.map((t) => t.name).join(", ")
                        : "None"}
                    </TableCell>
                    <TableCell>
                      <ColorBadge tone={STATUS_TONE[status] ?? "slate"} variant="outline">
                        {status.charAt(0).toUpperCase() + status.slice(1)}
                      </ColorBadge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(member.invited_date ?? member.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${member.name || member.email}`}>
                              <MoreHorizontal aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setClientsTarget(member)}>
                              <Building2 aria-hidden="true" />
                              Manage clients
                            </DropdownMenuItem>
                            {!isYou && (
                              <>
                                {status === "invited" ? (
                                  <DropdownMenuItem disabled={!canResendInvite(member, role)} onSelect={() => setAccessTarget(member)}>
                                    <Mail aria-hidden="true" />Resend invitation
                                  </DropdownMenuItem>
                                ) : (
                                  <DropdownMenuItem disabled={!member.is_active || !roles.some((r) => !r.is_suspended && r.id !== role?.id)} onSelect={() => setAccessTarget(member)}>
                                    <Shield aria-hidden="true" />Change role
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuSeparator />
                              </>
                            )}
                            {isYou ? null : member.is_active ? (
                              <DropdownMenuItem variant="destructive" onSelect={() => setDisableTarget(member)}>
                                <UserX aria-hidden="true" />
                                Disable
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem disabled={update.isPending} onSelect={() => void enable(member)}>
                                <UserCheck aria-hidden="true" />
                                Re-enable
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
      {accessTarget && <StaffAccessDialog member={accessTarget} roles={roles} onClose={() => setAccessTarget(null)} />}
      <ManageClientsDialog member={clientsTarget} onOpenChange={(o) => !o && setClientsTarget(null)} />
      <DisableStaffDialog member={disableTarget} onOpenChange={(o) => !o && setDisableTarget(null)} />
    </div>
  );
}
