/** Routes reachable without signing in (marketing, auth, legal, design previews). */
export const PUBLIC_PATHS = [
  "/landing",
  // The "ai quiz generator" search's landing page.
  "/quiz-generator",
  // The IB points / "what do I need?" calculator.
  "/grade-calculator",
  // The January mocks campaign page (ads and social posts).
  "/mocks",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/restore-account",
  "/accept-invite",
  "/privacy",
  "/terms",
  "/design",
  // Public topic notes + practice questions (server-rendered, indexable).
  "/notes",
  // Invite landing (/i/<code>) and shared quizzes/decks (/s/<token>).
  "/i",
  "/s",
  // "Ask a parent to pay" links (/pay/<token>): the payer has no account.
  "/pay",
  // One-click "Refund my pass" / cancel-trial links (/refund/<signed token>).
  "/refund",
  // Survey links from email (/feedback?token=…, /feedback/why?t=…): answered without signing in.
  "/feedback",
];

export function isPublicPath(path: string): boolean {
  return PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}
