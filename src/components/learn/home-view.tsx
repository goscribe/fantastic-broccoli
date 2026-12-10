"use client";

import { useRef } from "react";
import Link from "next/link";
import { Layers } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuthUser } from "@/lib/api/auth";
import { createStudySession } from "@/lib/api/study";
import { uploadFiles, analyzeFiles } from "@/lib/api/materials";
import { startWorkspaceFromUploads, workspaceTitleFromFiles, fileBasename } from "@/lib/start-from-uploads";
import { UPLOAD_ACCEPT } from "@/lib/uploads";
import { emitTreeChanged } from "@/lib/tree-events";
import { launchStart, sessionResult } from "@/lib/pending-start";
import { fileWaitLabel } from "@/lib/session-wait";
import { useDaypart } from "@/lib/use-daypart";
import type { Daypart } from "@/lib/daypart";
import type { HomeSummary } from "@/lib/home-action";
import { HomeBanner, HomeBannerError } from "@/components/learn/today-card";
import { SubjectsGrid } from "@/components/learn/subjects-grid";
import { StreakCard } from "@/components/learn/streak-card";
import { CourseShelf } from "@/components/courses/course-shelf";
import { Mascot } from "@/components/rewards/mascot";
import { useRewards, useStreak } from "@/lib/rewards";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import "@/lib/i18n/rewards";
import "@/app/design/design.css";
import { prepareStart } from "@/lib/start-step-client";

/** The same buckets as the banner's sky (src/lib/daypart.ts), so the words and the scene agree. */
const GREETING: Record<Daypart, string> = {
  morning: "Good morning",
  afternoon: "Good afternoon",
  evening: "Good evening",
  night: "Good evening",
  late: "Up late",
};

/** Home's frame: the main column, and the rail beside it from lg up. */
const frame = "mx-auto flex w-full max-w-[1180px] flex-col gap-6 px-4 pb-12 pt-5 sm:px-6 sm:pt-6 lg:flex-row";

export function useGreeting(): string {
  const { user } = useAuthUser();
  const daypart = useDaypart();
  const firstName = user?.name?.trim().split(/\s+/)[0];
  return `${daypart ? GREETING[daypart] : "Hello"}${firstName ? `, ${firstName}` : ""}`;
}

/**
 * The signed-in home: the banner (greeting, the week's plan, today's one
 * action on today's day), the subjects and courses; beside them the rail
 * (the streak and its week, the cat and its points, a quiet way into
 * flashcards). On phones the streak card and the flashcards / points tiles
 * sit under the banner instead of the rail. Flashcard reviews are optional:
 * no count of cards due anywhere on home.
 *
 * The action, the subject tiles and the due counts come from one
 * `home.summary` call, which the page waits for alone. The week, the streak,
 * the cat's points and the courses each load on their own and never hold
 * the action back.
 */
export function HomeView({ summary }: { summary: HomeSummary }) {
  const router = useRouter();
  const greeting = useGreeting();
  const fileRef = useRef<HTMLInputElement>(null);
  const uploading = false;

  /**
   * From home an upload is the first win: 5 questions on it, not a half-hour plan. The tap goes straight to the
   * one wait (lib/session-wait.ts); the upload and the start run while it is on screen.
   */
  const onFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files);
    const target = summary.subjects[0]?.id;
    launchStart(router, { title: fileWaitLabel(list[0].name), source: "file", quickStart: true, workspaceId: target }, async () => {
      if (!target) {
        const created = await startWorkspaceFromUploads(list);
        return sessionResult(created.workspaceId, created.session);
      }
      const fileIds = await uploadFiles(target, list);
      analyzeFiles(target, fileIds).catch(() => {});
      emitTreeChanged();
      const session = await createStudySession(
        await prepareStart({
          workspaceId: target,
          title: workspaceTitleFromFiles(list),
          depth: "light" as const,
          durationMinutes: 5,
          quickStart: true,
          topics: list.map((f) => fileBasename(f.name)).filter(Boolean).join(", ").slice(0, 2000) || undefined,
        }),
      );
      return sessionResult(target, session);
    });
  };

  // Nothing uploaded and never studied: home is the upload action and nothing else.
  const brandNew = summary.action.kind === "upload";
  return (
    <div className={frame}>
      <input ref={fileRef} type="file" multiple accept={UPLOAD_ACCEPT} className="hidden" onChange={(e) => void onFiles(e.target.files)} />
      <div className="flex min-w-0 flex-1 flex-col gap-4 sm:gap-5">
        <HomeBanner greeting={greeting} summary={summary} uploading={uploading} onUpload={() => fileRef.current?.click()} />
        {!brandNew && <PhoneStreak />}
        {!brandNew && <SubjectsGrid subjects={summary.subjects} onNew={() => router.push("/new-subject")} />}
        {/* Courses from the course picker: a compact shelf (or one "pick a course" row) under the subjects. */}
        {!brandNew && <CourseShelf />}
      </div>
      {!brandNew && (
        <div className="rail-flat hidden w-full shrink-0 flex-col lg:flex lg:w-[300px]">
          <RailStreak />
          <HomeCatCard />
          <FlashcardsCard />
        </div>
      )}
    </div>
  );
}

function useShopSummary() {
  const { data: rewards } = useRewards();
  if (!rewards) return null;
  const affordable = rewards.catalog.some(
    (item) =>
      item.cost <= rewards.balance &&
      (item.slot === "freeze" ? rewards.freezes < rewards.maxFreezes : !rewards.owned.includes(item.id)),
  );
  return { balance: rewards.balance, affordable };
}

/** Phones: the streak card with the flashcards and points tiles under the banner (desktop has them in the rail). */
function PhoneStreak() {
  const { data: streak } = useStreak();
  const shop = useShopSummary();
  return <StreakCard streak={streak} points={shop?.balance ?? 0} canAfford={!!shop?.affordable} tiles className="lg:hidden" />;
}

function RailStreak() {
  const { data: streak, isPending } = useStreak();
  if (isPending) return <div aria-hidden className="h-[132px] animate-pulse rounded-2xl bg-muted" />;
  return <StreakCard streak={streak} />;
}

/**
 * The way into flashcards from home: quiet and last in the rail, with no
 * count of cards due (reviews are there for whoever wants them, never a
 * to-do). Mistakes to fix are the banner's job when they are the next step.
 */
function FlashcardsCard() {
  return (
    <Link href="/flashcards" className="life-card life-press group flex items-center gap-3 p-3.5" data-testid="home-flashcards-card">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
        <Layers className="size-[18px]" strokeWidth={2.25} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-ui font-bold">Flashcards</span>
        <span className="block text-caption leading-snug text-muted-foreground">Review your cards whenever you like.</span>
      </span>
    </Link>
  );
}

/** The shop from home: the cat in its outfit, the points balance, one tap to spend them. */
function HomeCatCard() {
  const { t } = useI18n();
  const shop = useShopSummary();
  if (!shop) return null;
  return (
    <Link href="/shop" className="life-card life-press group flex items-center gap-3.5 p-3.5">
      <span className="grid size-[64px] shrink-0 place-items-end justify-center overflow-hidden rounded-full bg-muted">
        <Mascot pose="wave" className="cat-wiggle mb-0.5 h-[56px] w-[48px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="text-ui font-bold">{t("rewards.homeTitle")}</span>
          <span className="text-caption font-bold tabular-nums text-foreground">{t("rewards.ptsValue").replace("{n}", String(shop.balance))}</span>
        </span>
        <span className={cn("mt-0.5 block text-caption leading-snug", shop.affordable ? "font-semibold text-accent-dim" : "text-muted-foreground")}>
          {shop.affordable ? `${t("rewards.homeAfford")} →` : t("rewards.homeBody")}
        </span>
      </span>
    </Link>
  );
}

/** The summary failed: the banner says so with Retry; nothing on the page pretends there are no subjects. */
export function HomeError({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  const greeting = useGreeting();
  return (
    <div className={cn(frame, "lg:flex-col")}>
      <HomeBannerError greeting={greeting} onRetry={onRetry} retrying={retrying} />
    </div>
  );
}
