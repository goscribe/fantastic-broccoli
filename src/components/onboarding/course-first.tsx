"use client";

import { Fragment, forwardRef, useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Check, ChevronDown, Loader2, Play, Search } from "lucide-react";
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
     * Shown in the grid after the first two tiles (a full row), so the second
     * way in is on a phone's first screen. Phone and tablet only: from a
     * laptop up (1024px) it is the column beside the grid. After the results while searching.
     */
    ownNotes?: ReactNode;
  }
>(function CourseFirst({ lead, onStartCourse, onStartTopic, onFreeTopic, busyCourseId, ownNotes }, searchRef) {
  const { t } = useI18n();
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [full, setFull] = useState<Course[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  // The browser's region applies once the list has loaded (the server render has no browser).
  const [order, setOrder] = useState<CatalogBoard[]>(BOARD_ORDER);
  /** The board tab the student picked; until then the guessed one. */
  const [picked, setPicked] = useState<CatalogBoard | null>(null);
  const [expanded, setExpanded] = useState(false);
  /** First topics of the shown courses, as their outlines arrive. */
  const [starts, setStarts] = useState<Record<string, string>>({});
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
    // A student with an untouched subject already: its course says "Added". Older server: nothing is marked.
    coursesApi
      .mine()
      .then((mine) => setAdded(Object.fromEntries(mine.map((c) => [c.courseId, c.workspaceId]))))
      .catch(() => {});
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
  const freeText = cleanTopic(query);
  const nothing = !!results && results.courses.length === 0 && results.topics.length === 0;
  const busy = busyCourseId !== null;

  const subFor = (c: CourseSummary) =>
    added[c.id] ? (
      <span className="inline-flex items-center gap-1 font-extrabold">
        <Check className="size-3" strokeWidth={3.5} aria-hidden />
        {t("addSubject.added")}
      </span>
    ) : starts[c.id] ? (
      t("firstRun.tileSub").replace("{topic}", starts[c.id])
    ) : (
      t("firstRun.tileSubPlain")
    );

  /** Where "use your own notes" goes among the tiles: after the second, or after the last when there are fewer. */
  const slotAfter = Math.min(2, shown.length) - 1;
  const slot = ownNotes ? (
    <li className="fr-grid__slot fr-rise" style={{ "--i": 6 } as CSSProperties}>
      {ownNotes}
    </li>
  ) : null;

  const tile = (c: CourseSummary, eager: boolean) => (
    <CourseTile
      course={c}
      eager={eager}
      sub={subFor(c)}
      added={!!added[c.id]}
      busy={busyCourseId === c.id}
      dim={busy && busyCourseId !== c.id}
      disabled={busy}
      onClick={() => onStartCourse(c, !!added[c.id])}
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
        placeholder={t("firstRun.courseSearch")}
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
          {slot && <ul className="fr-grid">{slot}</ul>}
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
          {/* No courses to show (the list didn't load): their own notes are still there. */}
          {slot && (failed || (courses && !board)) && <ul className="fr-grid mt-3">{slot}</ul>}
          {courses && board && (
            <>
              <ul key={board} className="fr-grid mt-3" aria-label={t("firstRun.tilesLabel")}>
                {shown.map((c, i) => (
                  // A phone and a tablet show six before "Show all"; a laptop nine.
                  <Fragment key={c.id}>
                    <li data-course-tile={c.id} data-companion={i >= ownCount ? "" : undefined} className={cn("fr-rise", !expanded && i >= TILE_LIMIT && "hidden lg:block")} style={{ "--i": Math.min(i, 9) + 3 } as CSSProperties}>
                      {tile(c, i < TILE_LIMIT)}
                    </li>
                    {i === slotAfter && slot}
                  </Fragment>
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
function CourseTile({ course, sub, added, eager, busy, dim, disabled, onClick }: { course: CourseSummary; sub: React.ReactNode; added: boolean; eager: boolean; busy: boolean; dim: boolean; disabled: boolean; onClick: () => void }) {
  const fam = resolveSubjectFamily(null, course.subject || course.title);
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-busy={busy || undefined} className={cn("subject-tile fr-tile", dim && "opacity-60")} style={familyVars(fam) as CSSProperties}>
      <SubjectArt family={fam} eager={eager} />
      <span className="fr-tile__title">{course.title}</span>
      <span className="fr-tile__sub">
        {!added && <Play className="fr-tile__play" aria-hidden />}
        <span className="fr-tile__subtext">{sub}</span>
      </span>
      {busy && (
        <span className="absolute right-3 top-3 grid size-7 place-items-center rounded-full bg-white">
          <Loader2 className="size-4 animate-spin text-[var(--tile-a)]" />
        </span>
      )}
    </button>
  );
}
