import type { AssignedTenant, StaffRole, StaffUser } from "./types";

export function assignedRole(member: StaffUser, roles: StaffRole[]) {
  // Staff created before platform roles have only a tier.
  return roles.find((role) => member.role_id
    ? role.id === member.role_id
    : role.is_system && !!member.tier && role.tier === member.tier);
}

export function canResendInvite(member: StaffUser, role: StaffRole | undefined) {
  return member.is_active && member.status === "invited" && !!role && !role.is_suspended;
}

export function canReceiveEscalation(member: StaffUser, roles: StaffRole[]) {
  const role = assignedRole(member, roles);
  return member.is_active && member.status === "active" && !!role && !role.is_suspended &&
    (role.tier === "tier2" || role.tier === "admin" || role.permissions.includes("cases.resolve"));
}

// The backend only replaces the roles on client memberships when tenant_ids
// is included. Don't overwrite a client list changed since the form opened.
export function roleAssignment(member: StaffUser, role: StaffRole, current: AssignedTenant[]) {
  if (role.is_suspended || !member.is_active || member.status !== "active") throw new Error("This role change is unavailable.");
  const original = new Set(member.assigned_tenants?.map((tenant) => tenant.id));
  if (!member.assigned_tenants || original.size !== current.length || current.some((tenant) => !original.has(tenant.id))) {
    throw new Error("Client assignments changed. Refresh the staff list and try again.");
  }
  return { role_id: role.id, tenant_ids: current.map((tenant) => tenant.id) };
}
