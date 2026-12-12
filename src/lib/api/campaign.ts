/**
 * Client for the server's public `campaign` router (goscribe/server
 * src/routers/campaign.ts): the revision plan preview a visitor sees on
 * /mocks before signing up, and the page's funnel events. Contracts mirror
 * services/campaign/*.ts there (newer than the published @goscribe/server types).
 */
import { apiUrl } from "./config";
import { rpc } from "./study-session";
import { getAttribution } from "@/lib/attribution";
import { utmProps, type MocksBoard, type PlanPreview } from "@/lib/mocks-plan";

export interface PreviewInput {
  exams: { courseId: string; level?: "SL" | "HL"; date: string }[];
  minutesPerDay: number;
}

const tz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
};

export const fetchPlanPreview = (input: PreviewInput) =>
  rpc<PlanPreview>("campaign.previewPlan", "query", { ...input, timezone: tz() });

export type CampaignEvent =
  | "mocks.viewed"
  | "mocks.subjects_picked"
  | "mocks.dates_set"
  | "mocks.plan_previewed"
  | "mocks.signup_started"
  | "mocks.signup_completed"
  | "mocks.plan_saved";

export interface CampaignProps {
  board?: MocksBoard;
  subjects?: number;
  daysToFirst?: number;
  edited?: number;
  minutesPerDay?: number;
  planDays?: number;
  method?: "google" | "email" | "login";
  newAccount?: boolean;
  saved?: number;
  skipped?: number;
  failed?: boolean;
}

const VISIT_KEY = "scribe.mocks.visit";

/** A random id for this tab's visit, so each funnel step counts once per visit. */
function visitId(): string | undefined {
  try {
    let id = window.sessionStorage.getItem(VISIT_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.sessionStorage.setItem(VISIT_KEY, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

/** Fire-and-forget: never throws, never waits, and `keepalive` lets an event sent while leaving still arrive. */
export function trackCampaign(event: CampaignEvent, props: CampaignProps = {}): void {
  if (typeof window === "undefined" || !apiUrl) return;
  try {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(props)) if (v !== undefined) clean[k] = typeof v === "number" ? Math.max(0, Math.round(v)) : v;
    const body = {
      event,
      props: {
        ...clean,
        ...utmProps(getAttribution()),
        visitId: visitId(),
        viewportWidth: Math.min(10_000, Math.max(0, Math.round(window.innerWidth))),
      },
    };
    if (!body.props.visitId) delete body.props.visitId;
    void fetch(`${apiUrl}/trpc/campaign.track`, {
      method: "POST",
      credentials: "include",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ json: body }),
    }).catch(() => {});
  } catch {
    /* analytics never breaks the page */
  }
}
