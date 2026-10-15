/**
 * Central place for cross-cutting permission conventions.
 *
 * Most permission checks in the app use string literals directly
 * (e.g. requirePermission(ctx, "users.manage")). This file only holds
 * conventions that must stay in sync across multiple files.
 */

/**
 * Roles whose members should automatically have access to every branch,
 * including branches created in the future.
 *
 * Rule: when a new branch is created, users holding any of these roles
 * are auto-granted user_location_access to that branch.
 *
 * ⚠️  These names must match Role.name EXACTLY. Renaming a role in the UI
 *     will silently break the auto-grant behavior for that role.
 */
export const ALL_BRANCH_ROLES = [
  "Owner",
  "Operations Manager",
  "Distributor Manager",
  "Accountant",
] as const;

export type AllBranchRole = (typeof ALL_BRANCH_ROLES)[number];

/**
 * Type guard: is the given role name an all-branch role?
 */
export function isAllBranchRole(name: string): name is AllBranchRole {
  return (ALL_BRANCH_ROLES as readonly string[]).includes(name);
}
