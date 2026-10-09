import { PROTECTED_PATH_ROLES, type UserRole } from "@/constants";

/** Only local application pages are linkable. Never allow API/logout or external URLs. */
export function safeNotificationActionUrl(value: unknown, role?: UserRole): string | null {
  if (typeof value !== "string" || value.length > 1024 || !value.startsWith("/") || value.startsWith("//")) return null;
  // Reject encoded separators/control characters as well as their literal forms.
  if (/[\\\s\u0000-\u001f\u007f]/.test(value) || /%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f|25)/i.test(value)) return null;
  try {
    const url = new URL(value, "https://notification.invalid");
    if (url.origin !== "https://notification.invalid") return null;
    const rule = PROTECTED_PATH_ROLES.find(({ prefix }) =>
      url.pathname === prefix || url.pathname.startsWith(prefix + "/"));
    if (!rule || (role && !rule.roles.includes(role))) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}
