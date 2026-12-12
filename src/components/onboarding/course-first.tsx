"use client";

import { forwardRef, useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { Check, ChevronDown, Loader2, Search } from "lucide-react";
import { coursesApi, type CatalogBoard, type CatalogTopic, type Course, type CourseLevel, type CourseSummary } from "@/lib/api/courses";
import { BOARD_ORDER, firstTopic, localBoardOrder, searchCatalog } from "@/lib/courses";
import { BOARD_TAB_LABEL, TILE_LIMIT, WIDE_TILE_LIMIT, boardTabs, firstScreenTiles, guessBoard } from "@/lib/course-first";
import { familyVars, resolveSubjectFamily } from "@/lib/subject-family";
import { cleanTopic } from "@/lib/first-run";
import { cn } from "@/lib/utils";
import { SubjectArt } from "@/components/learn/subject-tile";
import { TopicRow, loadAllCourses, loadCourse, loadCourses } from "@/components/courses/course-picker";
import { buttonClass } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/first-run";
import "@/lib/i18n/courses";

/** HL-only topics need HL; everything else starts at the course's default level. */
const levelFor = (course: Course, topic: CatalogTopic): CourseLevel | undefined => (course.levels?.length && topic.hlOnly ? "HL" : undefined);

/**
 * "Pick your course": a brand-new student's first screen. The catalogue's
 * courses as big tiles, one board at a time (IB, AP, A-level, GCSE), the
 * student's board chosen for them from what the app knows (a course they came
 * from, else their time zone and browser language). A tile is not a step:
 * one tap starts 5 questions on the course's first topic. The search finds
 * any course or topic, and text that matches nothing starts on exactly that
 * (a language topic too). A course the student already has says "Added".
 */
export const CourseFirst = forwardRef<
  HTMLInputElement,
  {
    /** Course ids to put first (what the app knows about this student). */
    lead: string[];
    /** A course tile was tapped: start on its first topic (`hasSubject`: the student already has this course). */
    onStartCourse: (course: CourseSummary, hasSubject: boolean) => void;
    /** A topic found by search. */
    onStartTopic: (course: Course, topic: CatalogTopic, level?: CourseLevel) => void;
    onFreeTopic: (text: string) => void;
    busyCourseId: string | null;
    /**
     * Picking several courses instead of starting one (the /mocks campaign
     * page, signed out): tiles toggle and say "Added", a searched topic picks
     * its course, nothing is fetched about the student's own subjects, and
     * free text starts nothing. `board` is the tab to open on.
     */
    pick?: { selected: string[]; board?: CatalogBoard | null; max?: number; placeholder?: string };
  }
>(function CourseFirst({ lead, onStartCourse, onStartTopic, onFreeTopic, busyCourseId, pick }, searchRef) {
  const { t } = useI18n();
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [full, setFull] = useState<Course[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  // The browser's region applies once the list has loaded (the server render has no browser).
  const [order, setOrder] = useState<CatalogBoard[]>(BOARD_ORDER);
  /** The board tab the student picked; until then the guessed one. */
  const [picked, setPicked] = useState<CatalogBoard | null>(pick?.board ?? null);
  const [expanded, setExpanded] = useState(false);
  /** First topics of the shown courses, as their outlines arrive. */
  const [, setStarts] = useState<Record<string, string>>({});
  /** Course id → the subject that already follows it ("Added"). */
  const [added, setAdded] = useState<Record<string, string>>({});

  const fetchList = () =>
    loadCourses()
      .then((list) => {
        setCourses(list);
        setOrder(localBoardOrder());
        setFailed(false);
      })
      .catch(() => setFailed(true));
  useEffect(() => {
    void fetchList();
    if (pick) return;
    // A student with an untouched subject already: its course says "Added". Older server: nothing is marked.
    coursesApi
      .mine()
      .then((mine) => setAdded(Object.fromEntries(mine.map((c) => [c.courseId, c.workspaceId]))))
      .catch(() => {});
    // Once, on mount: whether it picks never changes for a mounted picker.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tabs = useMemo(() => (courses ? boardTabs(courses, order) : []), [courses, order]);
  const board = picked ?? (courses ? guessBoard({ courses, order, lead }) : null);
  // The board's own courses, filled out with its neighbour's when it has only a few (GCSE's two, with A-level's).
  const picked_ = useMemo(() => (courses && board ? firstScreenTiles(courses, board, tabs, lead) : { tiles: [], own: 0 }), [courses, board, tabs, lead]);
  const all = picked_.tiles;
  const ownCount = picked_.own;
  const shown = useMemo(() => (expanded ? all : all.slice(0, WIDE_TILE_LIMIT)), [all, expanded]);
  const counts = useMemo(() => Object.fromEntries(tabs.map((b) => [b, courses?.filter((c) => c.board === b).length ?? 0])), [tabs, courses]);

  // The shown tiles' outlines are fetched ahead: the tile says where it starts, and the tap does not wait for them.
  useEffect(() => {
    let cancelled = false;
    for (const c of shown) {
      void loadCourse(c.id)
        .then((course) => {
          const name = firstTopic(course)?.topic.name;
          if (!cancelled && name) setStarts((s) => (s[c.id] === name ? s : { ...s, [c.id]: name }));
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [shown]);

  /** Topic search needs every outline: fetched once, on the first keystroke. */
  const wantTopics = () => {
    if (full || !courses) return;
    void loadAllCourses(courses).then(setFull);
  };

  const results = useMemo(() => (courses && query.trim() ? searchCatalog(query, courses, full ?? [], order) : null), [courses, full, query, order]);
  // Picking courses: free text is not a course, so it offers nothing.
  const freeText = pick ? "" : cleanTopic(query);
  const nothing = !!results && results.courses.length === 0 && results.topics.length === 0;
  const busy = busyCourseId !== null;

  const isAdded = (c: CourseSummary) => (pick ? pick.selected.includes(c.id) : !!added[c.id]);
  const full_ = !!pick?.max && pick.selected.length >= pick.max;
  const subFor = (c: CourseSummary) =>
    isAdded(c) ? (
      <span className="inline-flex items-center gap-1 font-extrabold">
        <Check className="size-3" strokeWidth={3.5} aria-hidden />
        {t("addSubject.added")}
      </span>
    ) : null;

  const tile = (c: CourseSummary, eager: boolean) => (
    <CourseTile
      course={c}
      eager={eager}
      sub={subFor(c)}
      added={isAdded(c)}
      pressed={pick ? isAdded(c) : undefined}
      busy={busyCourseId === c.id}
      dim={(busy && busyCourseId !== c.id) || (full_ && !isAdded(c))}
      disabled={busy || (full_ && !isAdded(c))}
      onClick={() => onStartCourse(c, isAdded(c))}
    />
  );

  return (
    <div className="w-full">
      <label htmlFor="first-run-search" className="sr-only">
        {t("course.searchLabel")}
      </label>
      <div className="fr-search">
      <Search className="fr-search__icon" aria-hidden />
      <input
        ref={searchRef}
        id="first-run-search"
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          wantTopics();
        }}
        onFocus={wantTopics}
        onKeyDown={(e) => {
          if (e.key === "Enter" && nothing && freeText.length >= 2) onFreeTopic(freeText);
        }}
        maxLength={100}
        autoComplete="off"
        enterKeyHint="search"
        placeholder={pick?.placeholder ?? t("firstRun.courseSearch")}
        className="fr-search__input"
      />
      </div>

      {failed && (
        <p role="alert" className="mt-3 text-small text-rose">
          {t("course.errorLoad")}{" "}
          <button type="button" onClick={() => void fetchList()} className="font-semibold underline">
            {t("course.retry")}
          </button>
        </p>
      )}

      {results ? (
        <div className="mt-4 flex flex-col gap-5" aria-live="polite">
          {results.courses.length > 0 && (
            <ul className="fr-grid" aria-label={t("course.searchCourses")}>
              {results.courses.slice(0, 6).map((c) => (
                <li key={c.id}>{tile(c, false)}</li>
              ))}
            </ul>
          )}
          {results.topics.length > 0 && (
            <section>
              <h2 className="mb-2 text-ui font-extrabold">{t("course.searchTopics")}</h2>
              <ul className="flex flex-col gap-1.5">
                {results.topics.map(({ course: c, topic }) => (
                  <li key={`${c.id}-${topic.id}`}>
                    <TopicRow topic={topic} context={c.title} onStart={() => onStartTopic(c, topic, levelFor(c, topic))} disabled={busy} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!full && results.topics.length === 0 && query.trim().length >= 2 && (
            <div className="flex items-center gap-2 text-small text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              {t("course.searchTopics")}…
            </div>
          )}
          {freeText.length >= 2 &&
            (full && nothing ? (
              // Nothing in the catalog matches: questions on exactly what they typed is the one thing to do.
              <div>
                <button type="button" onClick={() => onFreeTopic(freeText)} disabled={busy} className={buttonClass({ size: "lg", className: "h-auto min-h-[52px] w-full whitespace-normal py-3 leading-snug [overflow-wrap:anywhere]" })}>
                  {t("course.freeTopic").replace("{text}", freeText)}
                </button>
                <p className="mt-2 text-small text-muted-foreground">{t("course.freeTopicHint")}</p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onFreeTopic(freeText)}
                disabled={busy}
                className="flex min-h-[52px] w-full flex-col items-start justify-center gap-0.5 rounded-2xl border border-border bg-card px-3.5 py-2.5 text-left transition-colors hover:border-border-strong"
              >
                <span className="text-ui font-semibold [overflow-wrap:anywhere]">{t("course.freeTopic").replace("{text}", freeText)}</span>
                <span className="text-caption text-muted-foreground">{t("course.freeTopicAlso")}</span>
              </button>
            ))}
        </div>
      ) : (
        <>
          {tabs.length > 1 && (
            // A segmented control: one board at a time, each with how many courses it has.
            <div className="fr-segment mt-3" role="group" aria-label={t("addSubject.boards")}>
              {tabs.map((b) => (
                <button
                  key={b}
                  type="button"
                  aria-pressed={board === b}
                  data-board={b}
                  onClick={() => {
                    setPicked(b);
                    setExpanded(false);
                  }}
                  className="fr-segment__item"
                >
                  {BOARD_TAB_LABEL[b]}
                  {counts[b] > 0 && <span className="fr-segment__count" aria-hidden>{counts[b]}</span>}
                </button>
              ))}
            </div>
          )}
          {!courses && !failed && (
            <div className="fr-grid mt-3" aria-busy="true">
              {Array.from({ length: WIDE_TILE_LIMIT }, (_, i) => (
                <div key={i} className={cn("fr-tile-skeleton animate-pulse rounded-[var(--r-card)] bg-muted", i >= TILE_LIMIT && "hidden lg:block", i >= 4 && "max-sm:hidden")} />
              ))}
            </div>
          )}
          {courses && board && (
            <>
              <ul key={board} className="fr-grid mt-3" aria-label={t("firstRun.tilesLabel")}>
                {shown.map((c, i) => (
                  // A phone and a tablet show six before "Show all"; a laptop nine.
                  <li key={c.id} data-course-tile={c.id} data-companion={i >= ownCount ? "" : undefined} className={cn("fr-rise", !expanded && i >= TILE_LIMIT && "hidden lg:block")} style={{ "--i": Math.min(i, 9) + 3 } as CSSProperties}>
                    {tile(c, i < TILE_LIMIT)}
                  </li>
                ))}
              </ul>
              {!expanded && all.length > TILE_LIMIT && (
                <button
                  type="button"
                  onClick={() => setExpanded(true)}
                  className={cn(
                    "fr-showall mt-3",
                    // From a laptop up nine are already shown: the button is there only when more are left.
                    all.length <= WIDE_TILE_LIMIT && "lg:hidden",
                  )}
                >
                  {t("firstRun.showAll").replace("{count}", String(ownCount > TILE_LIMIT ? ownCount : all.length)).replace("{board}", BOARD_TAB_LABEL[board])}
                  <ChevronDown className="size-4" aria-hidden />
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
});

/**
 * A course on the first screen: its family's colour and art (the subject
 * tiles' language), the name over up to three lines, and where one tap
 * starts. A short row on a phone, a card from a tablet up.
 */
function CourseTile({ course, sub, eager, busy, dim, disabled, pressed, onClick }: { course: CourseSummary; sub: React.ReactNode; added: boolean; eager: boolean; busy: boolean; dim: boolean; disabled: boolean; /** A toggle (picking several): its on/off state. */ pressed?: boolean; onClick: () => void }) {
  const fam = resolveSubjectFamily(null, course.subject || course.title);
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-busy={busy || undefined} aria-pressed={pressed} className={cn("subject-tile fr-tile", dim && "opacity-60", pressed && "fr-tile--picked")} style={familyVars(fam) as CSSProperties}>
      <SubjectArt family={fam} eager={eager} />
      <span className="fr-tile__title">{course.title}</span>
      {sub && (
        <span className="fr-tile__sub">
          <span className="fr-tile__subtext">{sub}</span>
        </span>
      )}
      {busy && (
        <span className="absolute right-3 top-3 grid size-7 place-items-center rounded-full bg-white">
          <Loader2 className="size-4 animate-spin text-[var(--tile-a)]" />
        </span>
      )}
    </button>
  );
}
