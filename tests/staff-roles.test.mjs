import assert from "node:assert/strict";
import test from "node:test";
import { assignedRole, canReceiveEscalation, canResendInvite, roleAssignment } from "../lib/staff/roles.ts";

const responder = { id: "responder", tier: "tier2", is_system: true, is_suspended: false, permissions: [] };
const custom = { id: "reader", tier: null, is_system: false, is_suspended: false, permissions: ["cases.view"] };
const suspended = { ...custom, is_suspended: true };
const clients = [{ id: "client-a" }, { id: "client-b" }];
const staff = { status: "active", is_active: true, tier: null, role_id: custom.id, assigned_tenants: clients };

test("use platform role IDs, falling back only for legacy staff with a known tier", () => {
  const roles = [responder, custom];
  assert.equal(assignedRole(staff, roles), custom);
  assert.equal(assignedRole({ ...staff, role_id: null, tier: "tier2" }, roles), responder);
  assert.equal(assignedRole({ ...staff, role_id: "unknown", tier: "tier2" }, roles), undefined);
  assert.equal(assignedRole({ ...staff, role_id: null }, roles), undefined);
});

test("only active pending invitations with an available role can be resent", () => {
  const pending = { ...staff, status: "invited" };
  assert.ok(canResendInvite(pending, custom));
  assert.ok(!canResendInvite(staff, custom));
  assert.ok(!canResendInvite(pending, suspended));
  assert.ok(!canResendInvite(pending, undefined));
  assert.ok(!canResendInvite({ ...pending, is_active: false }, custom));
});

test("role changes preserve the exact set of clients and stop on stale assignments", () => {
  assert.deepEqual(roleAssignment(staff, responder, [...clients].reverse()), {
    role_id: responder.id, tenant_ids: ["client-b", "client-a"],
  });
  assert.throws(() => roleAssignment(staff, responder, [clients[0], { id: "client-c" }]));
  assert.throws(() => roleAssignment(staff, responder, [clients[0]]));
  assert.throws(() => roleAssignment({ ...staff, assigned_tenants: undefined }, responder, []));
  assert.throws(() => roleAssignment(staff, suspended, clients));
  assert.throws(() => roleAssignment({ ...staff, is_active: false }, responder, clients));
  assert.throws(() => roleAssignment({ ...staff, status: "invited" }, responder, clients));
});

test("a missing tier alone never makes a staff member a senior escalation target", () => {
  assert.ok(!canReceiveEscalation(staff, [custom]));
  assert.ok(!canReceiveEscalation(staff, []));
  const senior = { ...custom, permissions: ["cases.resolve"] };
  assert.ok(canReceiveEscalation(staff, [senior]));
  assert.ok(!canReceiveEscalation(staff, [{ ...senior, is_suspended: true }]));
  assert.ok(!canReceiveEscalation({ ...staff, status: "invited" }, [senior]));
  assert.ok(canReceiveEscalation({ ...staff, role_id: null, tier: "tier2" }, [responder]));
});
