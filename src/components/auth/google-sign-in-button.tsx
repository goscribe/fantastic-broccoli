"use client";

import { apiUrl } from "@/lib/api/config";
import { getSignupAttribution } from "@/lib/attribution";
import { markPendingOAuthSignup, SIGNUP_FLAG_PARAM } from "@/lib/gtag";
import { cn } from "@/lib/utils";

/** base64url-encodes the stored attribution for the OAuth handoff. */
function attributionParam(): string {
  const attribution = getSignupAttribution();
  if (!attribution) return "";
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(attribution));
    const b64 = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    return `&attribution=${b64}`;
  } catch {
    return "";
  }
}

/** Google's standard four-colour "G" (unaltered, per Google's sign-in branding rules). */
function GoogleLogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28a7.21 7.21 0 0 1 0-4.56V6.61H1.27a12 12 0 0 0 0 10.78l4.01-3.11z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.11C6.22 6.88 8.87 4.77 12 4.77z"
      />
    </svg>
  );
}

function safeRedirectPath(): string {
  const target = new URLSearchParams(window.location.search).get("redirect");
  return target && target.startsWith("/") && !target.startsWith("//")
    ? target
    : "/";
}

/** Append `?signup=1` so the landing page can report a new-account conversion. */
function withSignupFlag(redirect: string): string {
  const url = new URL(redirect, window.location.origin);
  url.searchParams.set(SIGNUP_FLAG_PARAM, "1");
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Navigates to the goscribe/server Google OAuth flow; on success the server
 * sets the auth cookie and redirects back to `redirect` on the frontend.
 *
 * Pass `newAccount` on the signup page so a newly created Google account
 * reports the Ads conversion even if the server does not add `?signup=1`.
 *
 * `prominent` is the first, primary choice on /signup and /login: full width
 * and taller, still Google's light button (white, hairline border, the
 * standard "G", "Continue with Google" / "Sign up with Google").
 */
export function GoogleSignInButton({
  label,
  newAccount = false,
  prominent = false,
  onStart,
  className,
}: {
  label: string;
  newAccount?: boolean;
  prominent?: boolean;
  /** Runs just before leaving for Google (e.g. to keep what the visitor came for in this browser). */
  onStart?: () => void;
  className?: string;
}) {
  const start = () => {
    onStart?.();
    const redirect = newAccount
      ? withSignupFlag(safeRedirectPath())
      : safeRedirectPath();
    if (newAccount) markPendingOAuthSignup();
    window.location.href = `${apiUrl}/auth/google?redirect=${encodeURIComponent(redirect)}${attributionParam()}`;
  };

  return (
    <button
      type="button"
      onClick={start}
      className={cn(
        prominent
          ? "flex h-[52px] w-full items-center justify-center gap-3 rounded-[16px] border border-border-strong bg-white px-5 text-[16px] font-bold text-foreground shadow-[0_2px_0_0_rgba(15,23,42,0.08)] transition hover:bg-muted active:translate-y-px active:shadow-none"
          : "w-full h-10 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground hover:bg-muted flex items-center justify-center gap-2",
        className,
      )}
    >
      <GoogleLogo className={prominent ? "h-5 w-5" : "h-4 w-4"} />
      {label}
    </button>
  );
}

export function AuthDivider() {
  return (
    <div className="flex items-center gap-3">
      <div className="h-px flex-1 bg-border" />
      <span className="text-xs text-muted-foreground">or</span>
      <div className="h-px flex-1 bg-border" />
    </div>
  );
}
