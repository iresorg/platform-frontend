"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createStaffRole, deleteStaffRole, disableStaff, fetchStaff, fetchStaffPermissions, fetchStaffRoles,
  fetchStaffTenants, inviteStaff, resendStaffInvite, setStaffTenants, updateStaff, updateStaffRole,
} from "@/lib/staff/api";
import type { InviteStaffPayload, StaffRolePayload, UpdateStaffPayload } from "@/lib/staff/types";

export const staffKeys = {
  list: ["staff"] as const,
  roles: ["staff-roles"] as const,
  permissions: ["staff-permissions"] as const,
  tenants: (userId: string) => ["staff", userId, "tenants"] as const,
};

export function useStaffQuery(enabled = true) {
  return useQuery({ queryKey: staffKeys.list, queryFn: fetchStaff, enabled, retry: false });
}

export function useInviteStaffMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: (payload: InviteStaffPayload) => inviteStaff(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKeys.list }),
  });
}

export function useUpdateStaffMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, payload }: { userId: string; payload: UpdateStaffPayload }) => updateStaff(userId, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKeys.list }),
  });
}

export function useDisableStaffMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => disableStaff(userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKeys.list }),
  });
}

export function useStaffTenantsQuery(userId: string | undefined) {
  return useQuery({
    queryKey: staffKeys.tenants(userId ?? ""),
    queryFn: () => fetchStaffTenants(userId as string),
    enabled: Boolean(userId),
    retry: false,
  });
}

export function useSetStaffTenantsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, tenantIds }: { userId: string; tenantIds: string[] }) => setStaffTenants(userId, tenantIds),
    onSuccess: (_, { userId }) => {
      void queryClient.invalidateQueries({ queryKey: staffKeys.list });
      void queryClient.invalidateQueries({ queryKey: staffKeys.tenants(userId) });
    },
  });
}

export function useResendStaffInviteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: resendStaffInvite,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKeys.list }),
  });
}

export function useStaffRolesQuery(enabled = true) {
  return useQuery({ queryKey: staffKeys.roles, queryFn: fetchStaffRoles, enabled, retry: false });
}

export function useStaffPermissionsQuery() {
  return useQuery({ queryKey: staffKeys.permissions, queryFn: fetchStaffPermissions, retry: false });
}

type RoleChange =
  | { action: "create"; payload: StaffRolePayload }
  | { action: "edit"; id: string; payload: StaffRolePayload }
  | { action: "suspend" | "resume" | "delete"; id: string };

export function useStaffRoleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (change: RoleChange) => {
      switch (change.action) {
        case "create": return createStaffRole(change.payload);
        case "edit": return updateStaffRole(change.id, change.payload);
        case "delete": return deleteStaffRole(change.id);
        default: return updateStaffRole(change.id, { is_suspended: change.action === "suspend" });
      }
    },
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: staffKeys.roles }),
      queryClient.invalidateQueries({ queryKey: staffKeys.list }),
    ]),
  });
}
