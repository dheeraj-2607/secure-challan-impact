
/**
 * Remove credentials and sessions from the old localStorage
 * authentication prototype.
 *
 * Preserve sc_challans because challan migration happens later.
 */
export function cleanupLegacyAuthStorage(): void {
  localStorage.removeItem("sc_users");
  localStorage.removeItem("sc_session");
  localStorage.removeItem("sc_admin_identifier");
}
