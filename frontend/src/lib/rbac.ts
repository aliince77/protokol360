export const APPLICATION_ROLES = [
  "Sistem Yöneticisi",
  "Kurum Yöneticisi",
  "Kurum Sistem Admini",
  "Özel Kalem",
  "Personel",
  "Görüntüleyici",
] as const;

export type ApplicationRole = (typeof APPLICATION_ROLES)[number];

export function isSystemAdminRole(
  role: ApplicationRole | null | undefined
): boolean {
  return role === "Sistem Yöneticisi";
}

export function isInstitutionAdminRole(
  role: ApplicationRole | null | undefined
): boolean {
  return role === "Kurum Yöneticisi" || role === "Kurum Sistem Admini";
}

export function canManageUsersRole(
  role: ApplicationRole | null | undefined
): boolean {
  return isSystemAdminRole(role) || isInstitutionAdminRole(role);
}

export function canManageOperationsRole(
  role: ApplicationRole | null | undefined
): boolean {
  return (
    isSystemAdminRole(role) ||
    isInstitutionAdminRole(role) ||
    role === "Özel Kalem"
  );
}
