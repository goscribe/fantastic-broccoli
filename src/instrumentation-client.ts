/**
 * Runs before the app hydrates. Its only job: inside an admin onboarding
 * preview frame (the head script in the root layout set `__scribePreview`),
 * load the preview runtime, which answers the frame's requests
 * (lib/preview). Everywhere else it does nothing and loads nothing.
 */
const inPreview = typeof window !== "undefined" && !!(window as unknown as { __scribePreview?: unknown }).__scribePreview;

if (inPreview) {
  void import("./lib/preview/runtime").then((m) => m.startPreviewRuntime());
}

export function onRouterTransitionStart(url: string) {
  if (inPreview) void import("./lib/preview/runtime").then((m) => m.reportNavigation(url));
}
