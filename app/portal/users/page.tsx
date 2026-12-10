"use client";

import { RequirePermission } from "@/components/auth/require-permission";
import { useAuth } from "@/components/auth/auth-provider";
import { PortalUsersManager } from "@/components/customers/portal-users-manager";
import { MembersPanel } from "@/components/team/members-panel";
import { useCan } from "@/hooks/use-can";

// Live. A client admin manages its organization's members and invites
// through the tenant routes; an iRES admin viewing this portal manages the
// client's portal users through the admin routes instead.
export default function PortalUsersPage() {
  const { user } = useAuth();
  const can = useCan();
  const tenantId = user?.customer_id;
  const isIresAdmin = user?.role === "admin";

  return (
    <RequirePermission code="portal.user.manage">
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl">Users</h1>
          <p className="text-sm text-muted-foreground">
            {isIresAdmin
              ? "Invite people to this client's portal and resend pending invitations."
              : "People at your organization with portal access."}
          </p>
        </div>

        {!tenantId ? null : isIresAdmin ? (
          <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <PortalUsersManager customerId={tenantId} canInvite canDisable={false} />
          </section>
        ) : (
          <>
            {!can("members.invite") && (
              <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                Your account can see who has access but can&rsquo;t invite people yet. Ask your iRES contact to add them.
              </p>
            )}
            <MembersPanel tenantId={tenantId} />
          </>
        )}
      </div>
    </RequirePermission>
  );
}
