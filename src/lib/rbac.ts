export const PERMISSIONS = [
  "organization:manage",
  "branch:manage",
  "role:manage",
  "staff:manage",
  "patient:read",
  "patient:create",
  "patient:update",
  "appointment:read",
  "appointment:create",
  "appointment:update",
  "clinical:read",
  "clinical:write",
  "invoice:read",
  "invoice:create",
  "payment:record",
  "payment:refund",
  "payment:refund:approve",
  "document:read",
  "document:write",
  "attendance:read",
  "attendance:record",
  "attendance:correct",
  "leave:review",
  "leave:request",
  "reports:read",
  "subscription:manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const organizationAdminPermissions: Permission[] = [...PERMISSIONS];

const rolePermissions: Record<string, Permission[]> = {
  OWNER: organizationAdminPermissions,
  ORG_ADMIN: organizationAdminPermissions,
  BRANCH_MANAGER: [
    "branch:manage",
    "staff:manage",
    "patient:read",
    "patient:create",
    "patient:update",
    "appointment:read",
    "appointment:create",
    "appointment:update",
    "invoice:read",
    "invoice:create",
    "payment:record",
    "payment:refund",
    "document:read",
    "document:write",
    "attendance:read",
    "attendance:record",
    "attendance:correct",
    "leave:review",
    "leave:request",
    "reports:read",
  ],
  DOCTOR: [
    "patient:read",
    "appointment:read",
    "appointment:update",
    "clinical:read",
    "clinical:write",
    "attendance:record",
    "leave:request",
    "document:read",
  ],
  RECEPTIONIST: [
    "patient:read",
    "patient:create",
    "patient:update",
    "appointment:read",
    "appointment:create",
    "appointment:update",
    "invoice:read",
    "invoice:create",
    "payment:record",
    "attendance:record",
    "leave:request",
  ],
  ACCOUNTANT: [
    "invoice:read",
    "invoice:create",
    "payment:record",
    "payment:refund",
    "reports:read",
    "leave:request",
  ],
};

export const BUILTIN_ROLES = Object.keys(rolePermissions);

export function isBuiltinRole(role: string) {
  return BUILTIN_ROLES.includes(role.trim().toUpperCase());
}

export function hasPermission(
  role: string,
  permission: Permission,
  customPermissions: readonly string[] = [],
) {
  return (rolePermissions[role] ?? customPermissions).includes(permission);
}

export function isOrganizationWideRole(role: string) {
  return role === "OWNER" || role === "ORG_ADMIN";
}

export function canAccessBranch(
  role: string,
  requestedBranchId: string,
  assignedBranchIds: readonly string[],
) {
  return isOrganizationWideRole(role) || assignedBranchIds.includes(requestedBranchId);
}
