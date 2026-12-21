const MEMBER_ROLES = new Set(['consultant', 'firm', 'client']);

export function isStaffRole(role) {
  return !MEMBER_ROLES.has(role.code);
}

export function accessRoleOptions(roles, userType) {
  if (!userType) return roles;
  return userType === 'staff' ? roles.filter(isStaffRole) : [];
}
