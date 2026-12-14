// Internal iRES staff (GET/POST/PATCH /api/v1/admin/staff). Platform-wide,
// not tenant-scoped — so this works for an admin with no active tenant.

export type StaffTier = "tier1" | "tier2" | "admin";

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  tier: StaffTier | null;
  role_id?: string | null;
  role: string;
  role_name: string;
  // e.g. "active" / "invited" / "disabled" — the spec leaves it a free string.
  status: string;
  is_active: boolean;
  created_at: string;
  invited_date?: string | null;
  // Client tenants this analyst can switch into and work on.
  assigned_tenants?: AssignedTenant[];
}

export interface AssignedTenant {
  id: string;
  name: string;
  slug: string;
}

// Without a password the backend emails a 72-hour invite link; with one
// the account is active immediately.
export interface InviteStaffPayload {
  email: string;
  first_name?: string;
  last_name?: string;
  role_id: string;
  password?: string;
  tenant_ids?: string[];
}

export type InviteStaffResponse = Omit<StaffUser, "is_active" | "created_at">;

export interface UpdateStaffPayload {
  is_active?: boolean;
  role_id?: string;
  tenant_ids?: string[];
}

export interface StaffRole {
  id: string;
  name: string;
  is_system: boolean;
  is_suspended: boolean;
  tier: StaffTier | null;
  permissions: string[];
  created_at: string;
}

export interface StaffPermission {
  code: string;
  name: string;
}

export interface StaffRolePayload {
  name: string;
  permission_codes: string[];
}
