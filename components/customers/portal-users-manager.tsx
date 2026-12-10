"use client";

import { useState } from "react";
import { UserPlus, Users as UsersIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import { RelativeTime } from "@/components/shared/relative-time";
import { SecretOnce } from "@/components/shared/secret-once";
import { SkeletonCard } from "@/components/shared/skeletons";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useCreateCustomerUserMutation,
  useCustomerUsersQuery,
  useDisableCustomerUserMutation,
  useResendInviteMutation,
} from "@/lib/customers/queries";
import type { AdminCreateUserResponse, AdminCustomerUser } from "@/lib/customers/types";

// A client's portal users, managed from the SOC side: invite and resend
// (POST /admin/customers/:id/users, /admin/users/:id/resend-invite/ —
// admin, or Tier 2 for assigned customers) and disable
// (/admin/users/:id/disable — admin only).
// Used on the customer detail page and when an admin views a client's
// portal Users page.
function InviteUserDialog({ customerId, open, onOpenChange }: { customerId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<AdminCreateUserResponse | null>(null);
  const invite = useCreateCustomerUserMutation(customerId);

  async function submit() {
    if (!name.trim() || !email.trim()) return;
    try {
      const res = await invite.mutateAsync({ name: name.trim(), email: email.trim() });
      setResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the invite.");
    }
  }

  function close() {
    setName("");
    setEmail("");
    setResult(null);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(o) : close())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a portal user</DialogTitle>
          <DialogDescription>The invitation link expires in 72 hours.</DialogDescription>
        </DialogHeader>
        {!result ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invite-name">Name</Label>
              <Input id="invite-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane Doe" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invite-email">Email</Label>
              <Input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@client.com" />
            </div>
          </div>
        ) : result.invite_url ? (
          <SecretOnce label="invite link" value={result.invite_url} />
        ) : (
          <p role="status" className="text-sm">Invitation email requested for {result.email}.</p>
        )}
        <DialogFooter>
          {!result ? (
            <>
              <Button type="button" variant="outline" onClick={close}>Cancel</Button>
              <Button type="button" disabled={!name.trim() || !email.trim() || invite.isPending} onClick={() => void submit()}>
                {invite.isPending ? "Sending..." : "Send invite"}
              </Button>
            </>
          ) : (
            <Button type="button" onClick={close}>Done</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DisableUserDialog({
  customerId,
  user,
  onOpenChange,
}: {
  customerId: string;
  user: AdminCustomerUser | null;
  onOpenChange: (o: boolean) => void;
}) {
  const disable = useDisableCustomerUserMutation(customerId);

  async function confirm() {
    if (!user) return;
    try {
      await disable.mutateAsync(user.id);
      toast.success(`${user.name} disabled.`);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't disable this user.");
    }
  }

  return (
    <Dialog open={Boolean(user)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Disable {user?.name}?</DialogTitle>
          <DialogDescription>This immediately revokes all their sessions and portal access.</DialogDescription>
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

const STATUS_TONE: Record<AdminCustomerUser["status"], "blue" | "emerald" | "slate"> = {
  invited: "blue",
  active: "emerald",
  disabled: "slate",
};

function ResendInviteButton({ customerId, user }: { customerId: string; user: AdminCustomerUser }) {
  const resend = useResendInviteMutation(customerId);
  async function send() {
    try {
      await resend.mutateAsync(user.id);
      toast.success(`New invite email requested for ${user.email}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't resend the invite.");
    }
  }
  return (
    <Button variant="ghost" size="sm" disabled={resend.isPending} onClick={() => void send()}>
      {resend.isPending ? "Resending..." : "Resend invite"}
    </Button>
  );
}

export function PortalUsersManager({
  customerId,
  canInvite,
  canDisable,
}: {
  customerId: string;
  canInvite: boolean;
  canDisable: boolean;
}) {
  const { data, isLoading } = useCustomerUsersQuery(customerId);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [disableTarget, setDisableTarget] = useState<AdminCustomerUser | null>(null);

  return (
    <div className="flex flex-col">
      <div className="mb-3 flex justify-end">
        {canInvite && (
          <Button size="sm" onClick={() => setInviteOpen(true)}>
            <UserPlus aria-hidden="true" /> Invite user
          </Button>
        )}
      </div>
      {isLoading ? (
        <SkeletonCard className="h-24" />
      ) : !data || data.length === 0 ? (
        <EmptyState icon={UsersIcon} title="No portal users yet" />
      ) : (
        <div className="flex flex-col divide-y divide-border">
          {data.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-medium">{u.name}</p>
                <p className="text-xs text-muted-foreground">{u.email}</p>
              </div>
              <div className="flex items-center gap-2">
                {u.invited_date && (
                  <span className="text-xs text-muted-foreground">
                    invited <RelativeTime iso={u.invited_date} />
                  </span>
                )}
                <ColorBadge tone={STATUS_TONE[u.status]} variant="outline">{u.status}</ColorBadge>
                {canInvite && u.status === "invited" && <ResendInviteButton customerId={customerId} user={u} />}
                {canDisable && u.status !== "disabled" && (
                  <Button variant="ghost" size="sm" onClick={() => setDisableTarget(u)}>Disable</Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {canInvite && <InviteUserDialog customerId={customerId} open={inviteOpen} onOpenChange={setInviteOpen} />}
      {canDisable && (
        <DisableUserDialog customerId={customerId} user={disableTarget} onOpenChange={(o) => !o && setDisableTarget(null)} />
      )}
    </div>
  );
}
