/**
 * Who sees an /admin page (AdminShell, the admin layout): a signed-in System
 * Admin. Everyone else gets nothing rendered and is sent home; the server
 * rejects `admin.*` calls regardless. Pure, so it is tested (preview.test.ts).
 */
export type AdminGate = "loading" | "allowed" | "denied";

export function adminGate(user: { isAdmin?: boolean } | null | undefined, loading: boolean): AdminGate {
  if (loading) return "loading";
  return user?.isAdmin === true ? "allowed" : "denied";
}
