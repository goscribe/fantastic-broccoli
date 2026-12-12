import type { Metadata } from "next";
import { Cat, type CatPose } from "@/components/design/landing-mocks";
import { landingWrap } from "@/components/design/landing-page";
import { MocksPlanner } from "@/components/mocks/mocks-planner";
import { absoluteUrl } from "@/lib/seo";
import { MOCKS_BOARDS, MOCKS_PATH, mocksBoardFrom } from "@/lib/mocks-plan";
import { cn } from "@/lib/utils";

const title = "January mocks: a revision plan in seconds";
const description =
  "Your January mocks are coming. Give Scribe your subjects and exam dates and get a personalised, day-by-day revision plan in seconds. IB, A-level, AP and GCSE. Free to start.";
const shareTitle = "Your January mocks are coming | Scribe";

export const metadata: Metadata = {
  // The root layout's template adds "| Scribe".
  title,
  description,
  // Every variant (?board=, utm_*) is the one page.
  alternates: { canonical: MOCKS_PATH },
  openGraph: { url: absoluteUrl(MOCKS_PATH), title: shareTitle, description },
  twitter: { card: "summary_large_image", title: shareTitle, description },
};

const STEPS: { title: string; body: string; pose: CatPose }[] = [
  { title: "Tell Scribe your mocks", body: "Pick your subjects and the date of each mock. No account needed to see the plan.", pose: "pencil" },
  { title: "Get your plan", body: "Every day until your mocks gets a few short tasks: learn a topic, practise it, review it, then a timed paper and a last recap before each mock.", pose: "think" },
  { title: "Start today", body: "Sign up and the plan is saved with your subjects and dates. Today’s first session opens straight away. Miss a day and the plan moves the work forward.", pose: "flame" },
];

export default async function MocksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const board = mocksBoardFrom((await searchParams).board);
  const variant = MOCKS_BOARDS[board];
  return (
    <>
      <section className={cn(landingWrap, "pb-6 pt-6 sm:pb-8 sm:pt-10")} aria-labelledby="mocks-title">
        <div className="relative mx-auto max-w-[960px] pr-[92px] sm:pr-[170px] lg:pr-[230px]">
          <span className="inline-flex items-center rounded-full bg-[var(--accent-tint)] px-3 py-1 text-small font-extrabold text-accent">{variant.eyebrow}</span>
          <h1 id="mocks-title" className="mt-3 text-balance text-[clamp(32px,8.6vw,44px)] font-extrabold leading-[1.04] tracking-[-0.03em] sm:text-[54px] lg:text-[60px]">
            Your January mocks are coming.
          </h1>
          <p className="mt-3 max-w-[620px] text-read text-muted-foreground sm:mt-4">
            Give Scribe your {variant.who ? `${variant.who} ` : ""}subjects and exam dates. Get a personalised revision plan in seconds.
          </p>
          <Cat pose="book" eager className="absolute right-0 top-0 h-[96px] sm:h-[150px] lg:h-[190px]" />
        </div>
      </section>

      <section className={cn(landingWrap, "pb-12 sm:pb-16")} aria-label="Build your revision plan">
        <div className="mx-auto max-w-[960px]">
          <MocksPlanner board={board} />
        </div>
      </section>

      <section className="border-t border-border" aria-labelledby="mocks-how">
        <div className={cn(landingWrap, "py-12 sm:py-16")}>
          <h2 id="mocks-how" className="text-balance text-[30px] font-extrabold leading-[1.08] tracking-[-0.02em] sm:text-[40px]">
            How it works
          </h2>
          <ol className="mt-8 grid gap-3 sm:gap-4 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="life-card flex gap-4 p-5 md:block md:p-7">
                <Cat pose={step.pose} className="h-[72px] shrink-0 md:h-[96px]" />
                <div className="min-w-0 md:mt-5">
                  <div className="text-small font-extrabold text-muted-foreground">Step {i + 1}</div>
                  <h3 className="mt-1 text-[19px] font-extrabold leading-tight">{step.title}</h3>
                  <p className="mt-2 text-ui text-muted-foreground">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
