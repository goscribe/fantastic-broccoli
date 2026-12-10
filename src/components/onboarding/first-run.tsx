"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Camera, Clock, Gift, ListChecks, Upload } from "lucide-react";
import { Mascot } from "@/components/rewards/mascot";
import { PasteTextArt, TypeTopicArt, UploadNotesArt } from "@/components/graphics/own-notes-art";
import "./first-run.css";
import { createWorkspace, deleteWorkspace } from "@/lib/api/workspace";
import { addPastedText, analyzeFiles } from "@/lib/api/materials";
import { UploadStage, useReliableUpload } from "@/components/upload/reliable-upload";
import { isUploadCancelled } from "@/lib/upload-transfer";
import { createStudySessionQuietly } from "@/lib/api/study";
import { emitTreeChanged } from "@/lib/tree-events";
import { toastError } from "@/lib/toast";
import { UPLOAD_ACCEPT } from "@/lib/uploads";
import { cn } from "@/lib/utils";
import { createPortal } from "react-dom";
import { SessionWait, SessionWaitFrame } from "@/components/session/session-wait";
import { fileWaitLabel, type WaitInfo } from "@/lib/session-wait";
import { beginInPlaceWait, finishInPlaceWait } from "@/lib/pending-start";
import { clearActiveWait } from "@/lib/start-handoff";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/first-run";
import "@/lib/i18n/courses";
import "@/app/design/design.css";
import { CoursePicker, loadCourse, loadCourses } from "@/components/courses/course-picker";
import { CourseFirst } from "@/components/onboarding/course-first";
import { AddSubject } from "@/components/onboarding/add-subject";
import { startPickedTopics } from "@/components/courses/use-start-topic";
import { coursesApi, type CatalogTopic, type Course, type CourseLevel, type CourseSummary } from "@/lib/api/courses";
import { firstTopic, localBoardOrder } from "@/lib/courses";
import { markFirstScreenShown, track as trackFunnel, type FirstRunOption, type FunnelProps } from "@/lib/funnel";
import { NotesOffer, type NotesOfferSelection } from "@/components/onboarding/notes-offer";
import { attachedNotesApi } from "@/lib/api/notes";
import { getAttribution } from "@/lib/attribution";
import { hasAutoStarted, knownCourse, markAutoStarted, mayKnowCourse, readKnownCourseSignals, rememberAutoSession, type KnownCourse } from "@/lib/known-course";
import {
  PASTE_MAX_CHARS,
  PASTE_MIN_CHARS,
  pastedSubjectTitle,
  topicStart,
  uploadSubjectTitle,
} from "@/lib/first-run";
import type { ExamBoard } from "@/types";
import { prepareStart } from "@/lib/start-step-client";
import { quietFirstSession } from "@/lib/start-check-client";
import { FIRST_SESSION_DEFAULTS } from "@/lib/course-first";
import { earlyInput, settleWithin, wantsEarlyStart } from "@/lib/start-early";
import { depthToApi, studySessionApi } from "@/lib/api/study-session";
import { firstRunMode, readQuizSignals, rememberQuizSession, wantsQuizPath } from "@/lib/quiz-intent";
import "@/lib/i18n/quiz-path";

/** What the wait names while a session is made: its title (the topic) and, under it, the course. */
interface Making {
  title: string;
  sub?: string;
  /** Their own notes: the wait names the file, or "your notes" for pasted text, never the text itself. */
  source?: WaitInfo["source"];
}

/** "start" is the screen itself ("Pick your course", or "Add a subject"); the others open from its secondary options. */
type Mode = "start" | "course" | "upload" | "paste";
type Busy = "uploading" | "saving" | "building" | null;

/** One "viewed" per page load, however often the screen remounts. */
let viewedTracked = false;

/** Quiet text links (the topic picker, "Not your course? Change"). */
const quietLink =
  "flex min-h-11 items-center text-ui font-bold text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground";

/**
 * First screen after signup, home for anyone without a subject, and "New
 * subject" later. Its one job is a first question, fast: "Pick your course".
 * The catalogue's courses as big tiles, one board at a time (the student's
 * board guessed), with a search over courses and topics: tapping a tile
 * starts 5 questions on that course's first topic, with no level, unit or
 * topic to choose first. Anything typed that matches nothing starts on
 * exactly that. Above the courses, the other way in: "Start from your notes"
 * (upload, with a one-tap camera on phones and a drop target on a laptop;
 * paste; type a topic) as three soft cards, then "Pick your course".
 * Picking units and topics by hand (and IB SL/HL) is a quiet link.
 *
 * Nothing is asked before the first question of a brand-new student's first
 * session: no length, no "practice or just study?", no confidence, no paper
 * (FIRST_SESSION_DEFAULTS). Those come from the second session on.
 *
 * "Add a subject" later (`context="new_subject"`) is a different first view:
 * the whole catalogue next to "use your own notes" (see AddSubject). A course
 * tapped there is added and its page opened; nothing starts by itself.
 *
 * When the app already knows the course (the note page they signed up from,
 * the topic they practised before signing up, the ad's keyword; see
 * lib/known-course) a brand-new student is not asked at all: its Quick 5 is
 * started and the wait screen offers "Not your course? Change".
 *
 * A student who came for a quiz from their notes (the /quiz-generator page,
 * or an ad keyword like "ai quiz generator"; see lib/quiz-intent) opens on
 * "Upload your notes" instead: no course picker, no known-course start. The
 * upload makes the usual Quick 5, and "More ways to start" shows the rest.
 */
export function FirstRun({
  firstName,
  onSkip,
  fallbackWorkspaceId,
  context = "first_run",
  autoStart = false,
  initialMode = "start",
}: {
  firstName?: string;
  /** Offered only to learners who already have a subject to look around in. */
  onSkip?: () => void;
  /** An existing empty subject to use if a new one can't be created (e.g. the unverified one-subject limit). */
  fallbackWorkspaceId?: string;
  /** "new_subject": the same screen for adding a subject later; the first-run funnel events are not sent. */
  context?: "first_run" | "new_subject";
  /** A student with no subject at all: start the course the app already knows without asking (once per browser). */
  autoStart?: boolean;
  /** The view shown first ("paste" after an upload elsewhere didn't finish). */
  initialMode?: Mode;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const firstRun = context === "first_run";
  /** A first run's first session starts without the start step, and its wait screen does not ask the confidence. */
  const quiet = firstRun;
  /** First-run funnel events only from the first run itself, so adding a subject later doesn't skew them. */
  const track = useCallback<typeof trackFunnel>(
    (event, props, workspaceId) => {
      if (firstRun || !event.startsWith("first_run.")) trackFunnel(event, props, workspaceId);
    },
    [firstRun],
  );
  /** Came for a quiz from their own notes: the first view is the upload (read once, from this browser). */
  const [quiz] = useState(() => firstRun && wantsQuizPath(readQuizSignals(getAttribution()), Date.now()));
  const [mode, setMode] = useState<Mode>(() => firstRunMode({ firstRun, quiz, requested: initialMode }));
  // Retries the storage PUT, resumes after the background, and shows "didn't finish — try again" instead of failing silently.
  const upload = useReliableUpload();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");
  const [dragging, setDragging] = useState(false);
  /** The course tile whose Quick 5 is being started. */
  const [busyCourseId, setBusyCourseId] = useState<string | null>(null);
  /** What the wait screen names: the course and topic being started. */
  const [making, setMaking] = useState<Making | null>(null);
  /** Courses the app knows something about, shown first among the tiles. */
  const [lead, setLead] = useState<string[]>([]);
  /** The known course's Quick 5 is being started without asking. */
  const [auto, setAuto] = useState(false);
  // Something in this browser may name the course: the screen waits for the catalog instead of drawing a choice it is about to skip.
  const [resolving, setResolving] = useState(() => firstRun && !quiz && autoStart && !hasAutoStarted() && mayKnowCourse(readKnownCourseSignals(getAttribution())));
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const started = useRef(false);
  /** "Change" was tapped while the known course's session was being made. */
  const autoCancelled = useRef(false);
  const autoWork = useRef<Promise<void> | null>(null);
  /**
   * The one wait (lib/session-wait.ts) runs here in place while the session is made, and carries on, the same
   * screen and the same bar, on the session page: its clock starts with the wait and is handed to the session.
   */
  const [waitKey, setWaitKey] = useState<string | null>(null);
  const waitRef = useRef<{ key: string | null; info: WaitInfo }>({ key: null, info: { quickStart: true } });

  useEffect(() => {
    if (!firstRun) return;
    markFirstScreenShown();
    if (viewedTracked) return;
    viewedTracked = true;
    trackFunnel("first_run.viewed");
  }, [firstRun]);

  // Focus the field when switching to a typed option (not on first paint:
  // on a phone that would open the keyboard over the tiles).
  const pickMode = (next: Mode) => {
    setMode(next);
    setError(null);
    requestAnimationFrame(() => {
      if (next === "paste") pasteRef.current?.focus();
    });
  };

  /** Keeps a focused field above the on-screen keyboard. */
  const keepVisible = (e: React.FocusEvent<HTMLElement>) => {
    const el = e.currentTarget;
    setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
  };

  const subjectFor = async (title: string): Promise<string> => {
    try {
      const id = await createWorkspace(title);
      if (id) {
        emitTreeChanged();
        return id;
      }
    } catch (err) {
      if (!fallbackWorkspaceId) throw err;
    }
    if (fallbackWorkspaceId) return fallbackWorkspaceId;
    throw new Error(t("firstRun.errorStart"));
  };

  /** The session exists: its page takes the wait over (same words, the bar carrying on). */
  const toSession = (workspaceId: string, sessionId: string, session?: { generating?: boolean }) => {
    const { key, info } = waitRef.current;
    if (key) finishInPlaceWait(key, info, sessionId, session);
    router.push(`/workspace/${workspaceId}/session/${sessionId}`);
  };

  /** Where a session was just started: the first session of a first run asks nothing more. */
  const quietFrom = (workspaceId: string) => {
    if (quiet) quietFirstSession(`subject:${workspaceId}`);
  };

  const openSession = async (
    workspaceId: string,
    title: string,
    option: FirstRunOption,
    extra: { topics?: string; examBoard?: ExamBoard } = {},
  ) => {
    const base = { workspaceId, title, ...FIRST_SESSION_DEFAULTS, ...extra };
    // A first run starts with the defaults; adding a subject later asks how long first (a long answer makes it a full plan).
    // With no start step to open it, the first run asks for the pregenerated Quick 5 itself, as soon as the material
    // is in (lib/start-early.ts), and the create below claims it instead of writing a second one.
    const early =
      quiet && wantsEarlyStart(base)
        ? studySessionApi.pregenerate({ ...earlyInput(base), depth: depthToApi[base.depth] } as Parameters<typeof studySessionApi.pregenerate>[0])
        : null;
    const input = quiet ? base : await prepareStart(base);
    await settleWithin(early);
    quietFrom(workspaceId);
    setBusy("building");
    const session = await createStudySessionQuietly(input);
    // The quiz path's first quiz on their notes: its end screen offers the full session on the same notes.
    if (quiz && session && (option === "upload" || option === "camera" || option === "paste")) rememberQuizSession(workspaceId, session.id);
    track("first_run.session_requested", { option }, workspaceId);
    if (session) toSession(workspaceId, session.id, session);
    else router.push(`/workspace/${workspaceId}`);
  };

  const reset = () => {
    started.current = false;
    if (waitRef.current.key) clearActiveWait(waitRef.current.key);
    setWaitKey(null);
    setBusy(null);
    setBusyCourseId(null);
    setMaking(null);
    setAuto(false);
  };

  const run = async (option: FirstRunOption, work: () => Promise<void>, fallbackMessage: string, props: FunnelProps = {}) => {
    // A start made without asking that the student cancelled ("Change") is still finishing: wait for it, then carry on.
    if (started.current && !(autoCancelled.current && autoWork.current)) return;
    if (autoWork.current) await autoWork.current;
    if (started.current) return;
    started.current = true;
    setError(null);
    track("first_run.option_chosen", { option, ...props });
    try {
      await work();
    } catch (err) {
      reset();
      setError(toastError(err, fallbackMessage));
    }
  };

  const startUpload = (files: File[], option: "upload" | "camera") => {
    if (files.length === 0) return;
    void run(
      option,
      async () => {
        setBusy("uploading");
        const title = uploadSubjectTitle(files.map((f) => f.name), t("firstRun.myNotes"));
        const sizeKb = Math.round(files.reduce((s, f) => s + f.size, 0) / 1024);
        const startedAt = Date.now();
        track("first_run.upload_started", { option, fileCount: files.length, sizeKb });
        const workspaceId = await subjectFor(title);
        let fileIds: string[];
        try {
          // Resolves once every file is in, including after "Try again" on the failure screen.
          fileIds = await upload.run(workspaceId, files);
        } catch (err) {
          track("first_run.upload_failed", { option, durationMs: Date.now() - startedAt }, workspaceId);
          if (isUploadCancelled(err)) {
            // "Paste text instead": back to the screen, on the paste box.
            reset();
            pickMode("paste");
            return;
          }
          throw err;
        }
        track("first_run.upload_finished", { option, fileCount: files.length, sizeKb, durationMs: Date.now() - startedAt }, workspaceId);
        // Queues analysis; the Quick 5 starts once the first file is read.
        await analyzeFiles(workspaceId, fileIds).catch((err: unknown) => {
          trackFunnel("upload.failed", { stage: "analyze", fileCount: fileIds.length }, workspaceId);
          throw err;
        });
        // A camera photo's name ("IMG 2041") says nothing: those are "your notes".
        setMaking(uploadSubjectTitle(files.map((f) => f.name), "") ? { title: fileWaitLabel(files[0].name), source: "file" } : { title, source: "notes" });
        await openSession(workspaceId, title, option);
      },
      t("firstRun.errorUpload"),
    );
  };

  /** Typed text that matches no course or topic: a subject and 5 questions on exactly that. */
  const startTopic = (text: string) => {
    const start = topicStart(text);
    if (!start) return;
    void run(
      "topic",
      async () => {
        setBusy("building");
        setMaking({ title: start.title });
        const workspaceId = await subjectFor(start.title);
        await openSession(workspaceId, start.title, "topic", {
          topics: start.topics,
          examBoard: start.examBoard,
        });
      },
      t("firstRun.errorStart"),
    );
  };

  const pastedLength = pasted.trim().length;
  const pasteReady = pastedLength >= PASTE_MIN_CHARS && pastedLength <= PASTE_MAX_CHARS;
  const startPaste = () => {
    if (!pasteReady) {
      pasteRef.current?.focus();
      return;
    }
    void run(
      "paste",
      async () => {
        const title = pastedSubjectTitle(pasted, t("firstRun.pastedNotes"));
        setMaking({ title, source: "notes" });
        setBusy("saving");
        const workspaceId = await subjectFor(title);
        await addPastedText(workspaceId, pasted, title);
        await openSession(workspaceId, title, "paste");
      },
      t("firstRun.errorStart"),
    );
  };

  /** The course whose notes were offered on this screen, so picking a topic by hand instead counts as passing the offer over. */
  const offered = useRef<{ courseId: string; noteCount: number } | null>(null);
  const onNotesOffered = useCallback((courseId: string, noteCount: number) => {
    offered.current = { courseId, noteCount };
    track("first_run.notes_offered", { courseId, noteCount });
  }, [track]);

  /**
   * "Start with Scribe's notes": the course's subject is made with the first
   * unit's notes in it as material, then a Quick 5 starts on the first topic.
   * No upload, nothing to choose. If the notes cannot be attached
   * (an older server), the Quick 5 still starts as it always did.
   */
  const startWithNotes = (course: Course, level: CourseLevel | undefined, selection: NotesOfferSelection) => {
    void run(
      "curriculum",
      async () => {
        setBusy("building");
        const first = selection.topics[0];
        const { workspaceId } = await coursesApi.enroll(course.id, level);
        emitTreeChanged();
        const attached = await attachedNotesApi
          .attach(workspaceId, course.id, selection.topics.map((x) => x.id))
          .then((out) => out.attached.length)
          .catch(() => 0);
        track("first_run.notes_accepted", { courseId: course.id, noteCount: attached }, workspaceId);
        if (attached > 0) track("notes.attached", { from: "first_run", courseId: course.id, noteCount: attached }, workspaceId);
        const { sessionId } = await coursesApi.startTopic({ courseId: course.id, topicId: first.id, ...(level ? { level } : {}) });
        track("first_run.session_requested", { option: "curriculum" }, workspaceId);
        if (attached > 0) track("notes.attached_session_started", { from: "first_run", courseId: course.id, noteCount: attached }, workspaceId);
        quietFrom(workspaceId);
        toSession(workspaceId, sessionId);
      },
      t("course.errorStart"),
    );
  };

  /** Course → unit → topic: the server reuses/creates the course's subject and starts a topic-mode Quick 5. */
  const startCourse = (course: Course, topic: CatalogTopic, level?: CourseLevel) => {
    if (offered.current?.courseId === course.id) track("first_run.notes_skipped", { courseId: course.id, noteCount: offered.current.noteCount });
    void run(
      "curriculum",
      async () => {
        setBusy("building");
        setMaking({ title: topic.name, sub: course.title });
        const { workspaceId, sessionId } = await coursesApi.startTopic({
          courseId: course.id,
          topicId: topic.id,
          ...(level ? { level } : {}),
        });
        emitTreeChanged();
        track("first_run.session_requested", { option: "curriculum" }, workspaceId);
        quietFrom(workspaceId);
        toSession(workspaceId, sessionId);
      },
      t("course.errorStart"),
    );
  };

  /**
   * A course tile was tapped: 5 questions on its first topic, at once. The
   * funnel records which course (`courseId`) and how long the start took; the
   * session's own `quick5.started` then carries the time since this screen
   * was first shown, which is the time to the first question.
   *
   * Nothing is asked before the start, and in a first run not on the wait
   * screen either ("How confident are you?" waits for the second session).
   */
  const startLikely = (summary: CourseSummary, hasSubject = false) => {
    void run(
      "curriculum",
      async () => {
        const tappedAt = Date.now();
        setBusyCourseId(summary.id);
        const course = await loadCourse(summary.id);
        const first = firstTopic(course);
        if (!first) throw new Error(t("course.errorStart"));
        setBusy("building");
        setMaking({ title: first.topic.name, sub: course.title });
        // A course they already have a subject for: its Quick 5 can be pregenerated and claimed by the start
        // (lib/start-early.ts). A brand-new course has no subject yet, so the start itself writes it.
        if (quiet && hasSubject) await settleWithin(coursesApi.pregenerateTopic({ courseId: course.id, topicId: first.topic.id }));
        const { workspaceId, sessionId } = await coursesApi.startTopic({ courseId: course.id, topicId: first.topic.id });
        emitTreeChanged();
        track("first_run.session_requested", { option: "curriculum", courseId: course.id, durationMs: Date.now() - tappedAt }, workspaceId);
        quietFrom(workspaceId);
        toSession(workspaceId, sessionId);
      },
      t("course.errorStart"),
      { courseId: summary.id },
    );
  };

  /**
   * "Add a subject": the course becomes a subject (the server reuses the one
   * that already follows it) and its page opens, where the student picks what
   * to study. No session is started, so there is no wait screen.
   */
  const addCourse = (summary: CourseSummary, level?: CourseLevel) => {
    void run(
      "curriculum",
      async () => {
        setBusyCourseId(summary.id);
        const { workspaceId } = await coursesApi.enroll(summary.id, level);
        emitTreeChanged();
        router.push(`/workspace/${workspaceId}`);
      },
      t("addSubject.errorAdd"),
      { courseId: summary.id },
    );
  };

  /**
   * The app already knows the course: its Quick 5 is started without a tap,
   * on the topic they were on when there is one, else the course's first.
   * "Change" on the wait screen stops it: a subject made in the meantime is
   * removed again (they never chose it) and the choice is shown.
   */
  const startKnown = (known: KnownCourse, summary: CourseSummary) => {
    markAutoStarted();
    setAuto(true);
    setBusy("building");
    setMaking({ title: summary.title });
    const work = run(
      "curriculum",
      async () => {
        const at = Date.now();
        const course = await loadCourse(summary.id);
        const named = course.units.flatMap((u) => u.topics).find((x) => x.id === known.topicId && !x.locked);
        const topic = named ?? firstTopic(course)?.topic;
        if (!topic) throw new Error(t("course.errorStart"));
        if (autoCancelled.current) return reset();
        setMaking({ title: topic.name, sub: course.title });
        const level = course.levels?.length && topic.hlOnly ? ("HL" as const) : undefined;
        const { workspaceId, sessionId } = await coursesApi.startTopic({ courseId: course.id, topicId: topic.id, ...(level ? { level } : {}) });
        if (autoCancelled.current) {
          await deleteWorkspace(workspaceId).catch(() => {});
          emitTreeChanged();
          return reset();
        }
        emitTreeChanged();
        rememberAutoSession(workspaceId, sessionId);
        track("first_run.session_requested", { option: "curriculum", courseId: course.id, durationMs: Date.now() - at }, workspaceId);
        quietFrom(workspaceId);
        toSession(workspaceId, sessionId);
      },
      t("course.errorStart"),
      { courseId: summary.id },
    );
    autoWork.current = work.finally(() => {
      autoWork.current = null;
    });
  };

  const changeCourse = () => {
    autoCancelled.current = true;
    setAuto(false);
    setBusy(null);
    setMaking(null);
  };

  // What this browser already says about the course: it leads the tiles, and for a brand-new student it starts.
  const resolved = useRef(false);
  useEffect(() => {
    // The quiz path asks for notes, not a course: nothing is started without asking.
    if (!firstRun || quiz || resolved.current) return;
    resolved.current = true;
    const signals = readKnownCourseSignals(getAttribution());
    if (!mayKnowCourse(signals)) return;
    void loadCourses()
      .then((list) => {
        const { known, lead: ids } = knownCourse(signals, list, localBoardOrder());
        setLead(ids);
        const summary = known && list.find((c) => c.id === known.courseId);
        if (known && summary && autoStart && !hasAutoStarted()) startKnown(known, summary);
      })
      .catch(() => {})
      .finally(() => setResolving(false));
    // Runs once: the signals are read when the screen first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Several units or topics ticked in the picker: the course's subject is added and one session starts over all of them. */
  const startCourseTopics = (course: Course, topics: CatalogTopic[], level?: CourseLevel) => {
    if (topics.length === 0) return;
    if (offered.current?.courseId === course.id) track("first_run.notes_skipped", { courseId: course.id, noteCount: offered.current.noteCount });
    void run(
      "curriculum",
      async () => {
        // "How long?" is asked (a learner's first sessions) while the picker is still on screen; not in a first run.
        const { workspaceId, sessionId } = await startPickedTopics({ courseId: course.id, topicIds: topics.map((x) => x.id), level }, () => setBusy("building"), !quiet);
        emitTreeChanged();
        track("first_run.session_requested", { option: "curriculum" }, workspaceId);
        quietFrom(workspaceId);
        toSession(workspaceId, sessionId);
      },
      t("course.errorStart"),
    );
  };

  const primaryButton =
    "btn-chunky inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-[16px] bg-accent px-5 text-[16px] font-extrabold text-white hover:bg-accent-dim disabled:opacity-50";

  const waiting = busy !== null;
  // The wait's clock starts with the wait (adjusting state while rendering: React's "previous renders" pattern).
  const waitInfo: WaitInfo = { title: making?.title, source: making?.source, quickStart: true };
  if (waiting && busy !== "uploading" && !waitKey) setWaitKey(beginInPlaceWait(waitInfo));
  useEffect(() => {
    waitRef.current = { key: waitKey, info: { title: making?.title, source: making?.source, quickStart: true } };
  }, [waitKey, making]);
  /** "Start from your notes": its handlers. */
  const ownNotes = {
    onUpload: () => pickMode("upload"),
    onPaste: () => pickMode("paste"),
    onTopic: () => {
      const el = searchRef.current;
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      el?.focus({ preventScroll: true });
    },
    onDropFiles: (files: File[]) => startUpload(files, "upload"),
  };
  const subTitle = mode === "course" ? t("course.pageTitle") : mode === "upload" ? t(quiz ? "quizPath.uploadTitle" : "firstRun.optUpload") : t("firstRun.optPaste");

  return (
    <div className="flex min-h-full w-full shrink-0 flex-col items-center bg-white px-4 pb-10 pt-2 sm:px-6 sm:pt-4">
      <div className={cn("w-full", !(firstRun && mode === "start" && !waiting) && "animate-fade-up", mode === "start" && !waiting ? (firstRun ? "max-w-[720px] lg:max-w-[1040px]" : "max-w-[1080px]") : "max-w-[720px]")}>
        {resolving && !waiting && <div className="min-h-[50dvh]" aria-busy="true" />}
        {busy === "uploading" && (
          <UploadStage
            upload={upload}
            title={t("firstRun.waitTitle")}
            fallbackStatus={t("firstRun.uploading")}
            time={t("firstRun.busyHint")}
            onPaste={upload.giveUp}
          />
        )}
        {waiting && busy !== "uploading" && waitKey && (
          // The one wait (lib/session-wait.ts): the same screen, words and bar the session page shows next,
          // so from the tap to question 1 there is one wait that carries on, not a second one.
          // Over the whole screen (a portal: this column's fade-in transform would pin "fixed" to it) in the session
          // page's own frame, so nothing moves when that page takes over.
          createPortal(
            <div className="fixed inset-0 z-40 flex">
              <SessionWaitFrame>
                <SessionWait waitKey={waitKey} info={waitInfo}>
                  {auto && (
                    <button type="button" onClick={changeCourse} className={cn(quietLink, "mt-4")}>
                      {t("firstRun.changeCourse")}
                    </button>
                  )}
                </SessionWait>
              </SessionWaitFrame>
            </div>,
            document.body,
          )
        )}
        {/* Kept mounted while a session is made, so a start that fails comes back to the same course and picks. */}
        <div className={waiting || resolving ? "hidden" : undefined}>
          {mode === "start" && !firstRun ? (
            <>
              <h1 className="mt-3 text-[26px] font-extrabold leading-tight tracking-tight sm:text-[30px]">{t("firstRun.newTitle")}</h1>
              <p className="mt-1.5 text-ui text-muted-foreground">{t("addSubject.lead")}</p>
              <div className="mt-5">
                <AddSubject
                  busyCourseId={busyCourseId}
                  onAddCourse={addCourse}
                  onOpenSubject={(workspaceId) => router.push(`/workspace/${workspaceId}`)}
                  onStartTopic={startCourse}
                  onFreeTopic={startTopic}
                  onUpload={startUpload}
                  onPaste={() => pickMode("paste")}
                  onPickByHand={() => pickMode("course")}
                />
              </div>
            </>
          ) : mode === "start" ? (
            <div className="fr-start">
              {/* The welcome: home's illustrated scene for their time of day, the cat waving, and what one tap does. */}
              <section className="hero-card fr-hero fr-rise" aria-labelledby="first-run-title" style={{ "--i": 0 } as CSSProperties}>
                <div aria-hidden className="hero-field pointer-events-none absolute inset-0 -z-10" />
                <div aria-hidden className="fr-hero__cat">
                  <span className="hero-field__ground" />
                  <Mascot pose="wave" className="cat-peek h-full" priority />
                </div>
                <div className="fr-hero__head">
                  {firstName && <p className="hero-eyebrow text-small font-extrabold">{t("firstRun.hi").replace("{name}", firstName)}</p>}
                  <h1 id="first-run-title" className="fr-hero__title">
                    {t("firstRun.title")}
                  </h1>
                </div>
                <div className="hero-copy fr-hero__copy">
                  <p className="text-ui font-semibold text-foreground/80">{t("firstRun.courseLead")}</p>
                  <TrustRow text={t("firstRun.footnote")} className="mt-2.5 lg:mt-0" />
                </div>
              </section>
              {/* Their own notes first, as one row of three soft cards (a different kind of thing from the course tiles below). */}
              <OwnNotesCard className="fr-rise mt-4" style={{ "--i": 1 } as CSSProperties} {...ownNotes} />
              <section className="fr-courses fr-rise" aria-labelledby="first-run-courses" style={{ "--i": 2 } as CSSProperties}>
                <h2 id="first-run-courses" className="fr-section__heading">
                  {t("firstRun.courseTitle")}
                </h2>
                <CourseFirst
                  ref={searchRef}
                  lead={lead}
                  busyCourseId={busyCourseId}
                  onStartCourse={startLikely}
                  onStartTopic={startCourse}
                  onFreeTopic={startTopic}
                />
                <button type="button" onClick={() => pickMode("course")} className={cn(quietLink, "mt-1 text-small")}>
                  {t("firstRun.pickByHand")}
                </button>
              </section>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[560px]">
              <button
                type="button"
                onClick={() => pickMode("start")}
                className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-ui font-bold text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                {t(quiz ? "quizPath.moreWays" : "firstRun.back")}
              </button>
              <div className="mt-1 flex items-center gap-3">
                {mode !== "course" && <OwnBadge kind={mode === "upload" ? "upload" : "paste"} />}
                <h1 className="text-[24px] font-extrabold leading-tight tracking-tight sm:text-[26px]">{subTitle}</h1>
              </div>
              {quiz && mode === "upload" && <p className="mt-2 text-ui text-muted-foreground">{t("quizPath.uploadLead")}</p>}
              <div className="mt-4">
                {mode === "upload" && (
                  <>
                    {/* Phones: the camera is one tap away. */}
                    <button type="button" onClick={() => cameraRef.current?.click()} className={cn(primaryButton, "sm:hidden")}>
                      <Camera className="size-5" />
                      {t("firstRun.takePhoto")}
                    </button>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-border text-[15px] font-semibold hover:border-border-strong sm:hidden"
                    >
                      <Upload className="size-4" />
                      {t("firstRun.chooseFile")}
                    </button>
                    {/* Larger screens: drop zone + file picker. */}
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragging(false);
                        startUpload(Array.from(e.dataTransfer.files), "upload");
                      }}
                      className={cn(
                        "hidden flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors sm:flex",
                        dragging ? "border-accent bg-accent-soft/50" : "border-border",
                      )}
                    >
                      <button type="button" onClick={() => fileRef.current?.click()} className={cn(primaryButton, "w-auto")}>
                        <Upload className="size-4" />
                        {t("firstRun.chooseFiles")}
                      </button>
                      <p className="text-[13px] text-muted-foreground">{dragging ? t("firstRun.dropActive") : t("firstRun.dropHint")}</p>
                    </div>
                    <input
                      ref={fileRef}
                      type="file"
                      multiple
                      accept={UPLOAD_ACCEPT}
                      className="hidden"
                      onChange={(e) => {
                        startUpload(Array.from(e.target.files ?? []), "upload");
                        e.target.value = "";
                      }}
                    />
                    <input
                      ref={cameraRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        startUpload(Array.from(e.target.files ?? []), "camera");
                        e.target.value = "";
                      }}
                    />
                    {quiz && (
                      <button type="button" onClick={() => pickMode("paste")} className={cn(quietLink, "mt-2 text-small")}>
                        {t("quizPath.pasteInstead")}
                      </button>
                    )}
                  </>
                )}

                {mode === "course" && (
                  <CoursePicker
                    onStart={startCourse}
                    onStartTopics={startCourseTopics}
                    onFreeTopic={startTopic}
                    unitTop={(course, level) => (
                      <NotesOffer
                        key={`${course.id}-${level ?? ""}`}
                        course={course}
                        level={level}
                        onOffered={(n) => onNotesOffered(course.id, n)}
                        onAccept={(selection) => startWithNotes(course, level, selection)}
                      />
                    )}
                  />
                )}

                {mode === "paste" && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      startPaste();
                    }}
                  >
                    <label htmlFor="first-run-paste" className="text-[13px] font-semibold">
                      {t("firstRun.pasteLabel")}
                    </label>
                    <textarea
                      ref={pasteRef}
                      id="first-run-paste"
                      value={pasted}
                      onChange={(e) => setPasted(e.target.value)}
                      onFocus={keepVisible}
                      rows={6}
                      placeholder={t("firstRun.pastePlaceholder")}
                      className="mt-1.5 max-h-[40dvh] min-h-[132px] w-full resize-y rounded-xl border border-border bg-card px-3.5 py-3 text-[16px] leading-relaxed text-foreground placeholder:text-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
                    />
                    <p className="mt-1 min-h-[18px] text-[12.5px] text-faint" aria-live="polite">
                      {pastedLength > PASTE_MAX_CHARS
                        ? t("firstRun.pasteTooLong")
                        : pastedLength > 0 && pastedLength < PASTE_MIN_CHARS
                          ? t("firstRun.pasteMore").replace("{count}", String(PASTE_MIN_CHARS - pastedLength))
                          : ""}
                    </p>
                    <button type="submit" disabled={!pasteReady} className={cn(primaryButton, "mt-2")}>
                      {t("firstRun.start")}
                      <ArrowRight className="size-4" />
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          <div className={cn(mode !== "start" && "mx-auto w-full max-w-[560px]")}>
            {error && (
              <p role="alert" className="mt-3 text-small text-rose">
                {error}
              </p>
            )}
            {/* "Add a subject" adds a course without starting anything: the line about 5 questions is not true of it. */}
            {mode !== "start" && <TrustRow text={t("firstRun.footnote")} className="mt-4" />}
            {onSkip && (
              <button
                type="button"
                onClick={() => {
                  track("first_run.option_chosen", { option: "skip" });
                  onSkip();
                }}
                className="mt-1 flex min-h-11 items-center text-small font-semibold text-muted-foreground hover:text-foreground"
              >
                {firstRun ? t("firstRun.skip") : t("firstRun.backHome")}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** "Free · 5 questions · about 2 minutes" as three small chips (the line splits on its dots; another shape stays one line). */
export function TrustRow({ text, className }: { text: string; className?: string }) {
  const parts = text.split("·").map((x) => x.trim()).filter(Boolean);
  const icons = [Gift, ListChecks, Clock];
  if (parts.length !== 3) return <p className={cn("text-caption text-muted-foreground", className)}>{text}</p>;
  return (
    <ul className={cn("fr-trust", className)} aria-label={text}>
      {parts.map((p, i) => {
        const Icon = icons[i];
        return (
          <li key={p} className="fr-trust__chip">
            <Icon className="size-3.5" aria-hidden strokeWidth={2.4} />
            {p}
          </li>
        );
      })}
    </ul>
  );
}

type OwnKind = "upload" | "paste" | "topic";
/** Each way in has a soft tint of its own hue (violet, teal, amber) and its own picture; the hue colours the art and the ring. */
const OWN = {
  upload: { vars: { "--own-hue": "#5a43d1", "--own-bg": "var(--accent-tint)", "--own-edge": "#dcd5f8" }, Art: UploadNotesArt },
  paste: { vars: { "--own-hue": "#0f766e", "--own-bg": "#e7f6f3", "--own-edge": "#c6e9e3" }, Art: PasteTextArt },
  topic: { vars: { "--own-hue": "#b45309", "--own-bg": "var(--flame-soft)", "--own-edge": "#f6e0bb" }, Art: TypeTopicArt },
} as const;

/** The upload and paste views open under the same picture as their card, on a small tile of its tint. */
function OwnBadge({ kind }: { kind: OwnKind }) {
  const { vars, Art } = OWN[kind];
  return (
    <span className="fr-own__badge" style={vars as CSSProperties} aria-hidden>
      <Art className="fr-own__badge-art" />
    </span>
  );
}

/**
 * "Start from your notes": the other way in, above the courses. Three soft
 * cards (a light tint of their hue, dark words, a hairline), so they read as
 * a different kind of thing from the saturated course tiles. Upload leads
 * (wider, a dashed drop zone, the app's primary "Choose files" button; the
 * whole card takes a dropped file), then paste and "type a topic".
 */
function OwnNotesCard({
  onUpload,
  onPaste,
  onTopic,
  onDropFiles,
  className,
  style,
}: {
  onUpload: () => void;
  onPaste: () => void;
  onTopic: () => void;
  onDropFiles: (files: File[]) => void;
  className?: string;
  style?: CSSProperties;
}) {
  const { t } = useI18n();
  const headingId = useId();
  const [dragging, setDragging] = useState(false);
  const tiles: { kind: OwnKind; label: string; hint: React.ReactNode; onClick: () => void }[] = [
    {
      kind: "upload",
      label: t("firstRun.optUpload"),
      hint: dragging ? (
        t("firstRun.dropActive")
      ) : (
        <>
          <span className="fr-own__hint-touch">{t("firstRun.optUploadHint")}</span>
          <span className="fr-own__hint-pointer">{t("firstRun.optUploadDrop")}</span>
        </>
      ),
      onClick: onUpload,
    },
    { kind: "paste", label: t("firstRun.optPaste"), hint: t("firstRun.optPasteHint"), onClick: onPaste },
    { kind: "topic", label: t("firstRun.optTopic"), hint: t("firstRun.optTopicHint"), onClick: onTopic },
  ];
  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  return (
    <section
      aria-labelledby={headingId}
      className={cn("fr-own", dragging && "fr-own--dragging", className)}
      style={style}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDragging(false);
        onDropFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="fr-own__head">
        <h2 id={headingId} className="fr-section__heading">
          {t("firstRun.ownNotes")}
        </h2>
        <p className="fr-own__lead">{t("firstRun.ownNotesLead")}</p>
      </div>
      <ul className="fr-own__tiles">
        {tiles.map(({ kind, label, hint, onClick }) => {
          const { vars, Art } = OWN[kind];
          return (
            <li key={kind} className={`fr-own__cell fr-own__cell--${kind}`}>
              <button type="button" onClick={onClick} data-own-notes={kind} className={cn("fr-own__tile", `fr-own__tile--${kind}`)} style={vars as CSSProperties}>
                <Art className="fr-own__art" />
                <span className="fr-own__text">
                  <span className="fr-own__title">{label}</span>
                  <span className="fr-own__hint">{hint}</span>
                </span>
                {kind === "upload" && (
                  <span className="btn-chunky fr-own__button" aria-hidden>
                    <Upload className="size-4 shrink-0" strokeWidth={2.6} />
                    <span className="truncate">{t("firstRun.chooseFiles")}</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
