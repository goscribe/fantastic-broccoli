import type { SubjectFamily } from "@/lib/subject-family";
import type { LmcSpec } from "@/lib/coding/lmc";

export type ActivityType =
  | "mcq"
  | "comprehension_check"
  | "flashcard_review"
  | "reading"
  | "worksheet"
  | "interactive"
  | "vocab_recall"
  | "cloze"
  | "explain_aloud"
  | "speaking";

export type ActivityStatus = "pending" | "in_progress" | "completed" | "skipped";

export type SessionDepth = "light" | "moderate" | "deep";

export type ExamBoard = "IB" | "AP" | "GCSE" | "A_LEVEL" | "SAT" | "OTHER";

export interface SessionNote {
  id: string;
  content: string;
  createdAt: string;
}

export interface PlanGenerationSnapshot {
  stage: "gathering" | "outlining" | "generating" | "verifying" | "finalizing";
  completed?: number;
  total?: number;
  label?: string;
  activities: { title: string; type: string }[];
  finished: string[];
  /** ISO time the server started generating. */
  startedAt: string;
  updatedAt: string;
}

export interface StudySession {
  id: string;
  workspaceId: string;
  title: string;
  description?: string;
  depth: SessionDepth;
  durationMinutes: number;
  comments: SessionNote[];
  activities: SessionActivity[];
  progress: number;
  generating: boolean;
  /** Where generation currently is, for resuming the loading screen on load. */
  generationProgress?: PlanGenerationSnapshot;
  /** Quick 5: a single easy 5-question quiz (first session / daily "5 more"). */
  quickStart: boolean;
  /** Built from the learner's mistakes ("Practice my mistakes"). */
  mistakesPractice?: boolean;
  /** Made by Scribe for the learner (e.g. a mistakes review), not started by them. */
  autoCreated?: boolean;
  /** The learner's own 0-10 confidence, when one was asked for this session (not by default: a Quick 5 never asks). */
  confidenceBefore?: number;
  /** Nothing was asked and the student's history on the topic is weak: the notes come before the questions. */
  notesFirst?: boolean;
  /** Catalog topics the session is on: "<courseId>:<topicId>[,<topicId>…]". */
  courseTopic?: string;
  /** The paper chosen on the start check (a server paper id, e.g. "ib-math-p1"). */
  paperFocus?: string;
  /** "Just study the topic": readings with their figures and no practice questions. */
  mode?: "study";
  /** What the session was planned around, as the planner was given it. */
  topics?: string;
  subject?: string;
  status: "active" | "paused" | "completed" | "failed";
  startDate: string;
  endDate?: string;
  examBoard?: ExamBoard;
  syllabus?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionActivity {
  id: string;
  sessionId: string;
  type: ActivityType;
  title: string;
  description?: string;
  content: ActivityContent;
  order: number;
  status: ActivityStatus;
  estimatedMinutes: number;
  timeSpentSeconds?: number;
  highlights?: SessionHighlight[];
  meta?: Record<string, unknown>;
  /** Autosaved in-progress state (answers, position) for resuming. */
  draft?: Record<string, unknown>;
  /** Scribe's optional end-of-session review: skipping it never leaves the session unfinished. */
  optional?: boolean;
}

/** A persisted reading highlight (studySession.addHighlight). */
export interface SessionHighlight {
  id: string;
  activityId: string;
  text: string;
  color: string;
  note?: string;
  paragraph: number;
  startChar: number;
  endChar: number;
  createdAt: string;
}

export type ActivityContent =
  | McqContent
  | ComprehensionContent
  | FlashcardContent
  | ReadingContent
  | WorksheetContent
  | InteractiveContent
  | VocabRecallContent
  | ClozeContent
  | ExplainAloudContent
  | SpeakingActivityContent;

export interface McqQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  /** Figures the question shows or options choose between ([[figure:ID]] tokens). */
  figures?: ReadingFigure[];
  userAnswer?: number;
  /** `Flashcard` row this question tests; answers record SM-2 attempts on it. */
  sourceFlashcardId?: string;
  /** Question-bank origin of a spaced-review question; answers are re-marked server-side. */
  bankRef?: { artifactId: string; index: number };
  /** A Quick 5 question's rung: medium and hard by default; an easy first one only for a student struggling on the topic. */
  difficulty?: "easy" | "medium" | "hard";
  /** Its number in the student's uploaded question bank (the question is theirs, as printed). */
  sourceNumber?: number;
}

export interface McqContent {
  type: "mcq";
  questions: McqQuestion[];
  /**
   * Questions still being written behind these (goscribe/server first-question.ts):
   * question one is shown seconds after an upload while the rest of the Quick 5 is
   * written; they are appended to `questions` as they land. Absent or 0: complete.
   */
  pendingQuestions?: number;
  /** "question_bank": the questions are the student's own file's, played as printed. */
  source?: string;
}

export interface ComprehensionContent {
  type: "comprehension_check";
  originalText: string;
  /** Short-answer check: ONE question on the passage (old checks have none: rewrite the passage). */
  question?: string;
  /** Recall checks: four options (the student then says why); empty for a short answer. */
  options?: string[];
  answerIndex?: number;
  keyPoints?: string[];
  modelAnswer?: string;
  userRewrites: string[];
  evaluations: ComprehensionEvaluation[];
  passedAt?: string;
}

export interface ComprehensionEvaluation {
  attempt: number;
  score: number;
  feedback: string;
  passed: boolean;
  /** Short-answer checks: which key points the answer made. */
  points?: { point: string; made: boolean }[];
}

export interface FlashcardContent {
  type: "flashcard_review";
  cards: {
    front: string;
    back: string;
    known: boolean | null;
    /** Backing relational `Flashcard` row for SRS progress tracking. */
    flashcardId?: string;
  }[];
}

export interface GraphFigureExpression {
  latex: string;
  label?: string | null;
}

export interface ReadingGraphFigure {
  id: string;
  type: "graph";
  title: string;
  xLabel: string;
  yLabel: string;
  expressions: GraphFigureExpression[];
}

export interface ReadingImageFigure {
  id: string;
  type: "image";
  url: string;
  caption: string;
}

/** LLM-authored self-contained HTML/JS visualizer, rendered sandboxed. */
export interface ReadingHtmlFigure {
  id: string;
  type: "html";
  title: string;
  html: string;
}

/**
 * A model-written 3D or interactive visual, run in a locked-down sandbox
 * (lib/visual-sandbox.ts) with a static fallback and alt text.
 */
export interface ReadingVisualFigure {
  id: string;
  type: "visual";
  kind: "3d" | "interactive";
  title: string;
  alt: string;
  libs: string[];
  code: string;
  fallbackSvg: string;
  fallbackPng?: string;
  /** Past the per-reading cap: only the fallback is shown. */
  staticOnly?: boolean;
}

export type ReadingFigure =
  | ReadingGraphFigure
  | ReadingImageFigure
  | ReadingHtmlFigure
  | ReadingVisualFigure;

/** Where a source-first reading's text comes from (the student's own notes). */
export interface ReadingSource {
  kind: "notes";
  documents?: string[];
  pages?: number[];
  /** Ready-made badge, e.g. "From your notes: physics.pdf, p. 3". */
  label?: string;
}

export interface ReadingContent {
  type: "reading";
  text: string;
  figures?: ReadingFigure[];
  highlights?: { start: number; end: number; note: string }[];
  completed: boolean;
  /** "source": the student's notes verbatim; "scribe"/"topic": written by Scribe. */
  mode?: "source" | "scribe" | "topic";
  source?: ReadingSource;
  /** Teach-back checklist (used by the server). */
  keyPoints?: string[];
  /** Typed blocks (origin "source" | "scribe"); inline quick checks live here. */
  blocks?: { type: string; origin?: "source" | "scribe"; text?: string; [key: string]: unknown }[];
}

export interface WorksheetFigure {
  figure: string;
  title: string;
  caption?: string;
  source?: { file: string; page: number };
}

export interface MarkSchemePoint {
  point: number;
  requirements: string;
}

/** One level of a level-marked essay (practice papers). */
export interface MarkBand {
  level: number;
  minMarks: number;
  maxMarks: number;
  descriptor: string;
}

export interface MarkScheme {
  points: MarkSchemePoint[];
  totalPoints: number;
  /** Level-marked essays: marked by best-fit level. */
  bands?: MarkBand[];
  /** Long-answer questions: the board's level descriptors (marking guidance; marks stay per point). */
  levels?: MarkBand[];
}

export interface MarkedPoint extends MarkSchemePoint {
  achievedPoints: number;
  feedback: string;
  /** Long-answer marking: the words of the answer that earned (or attempted) this point, verbatim. */
  quote?: string;
  /** Marking evidence (a newer server and marker; all optional): the point has its full marks. */
  awarded?: boolean;
  /** The exact words of the answer that earned this point; null when there are none to show. */
  evidence?: string | null;
  /** A point short of full marks: one line on what the answer still needs (a pointer, not the answer). */
  missing?: string | null;
  /** Marks on this point won back by "Recover your last mark", not on the first try. */
  recovered?: number;
}

export interface PartMarking {
  points: MarkedPoint[];
  achievedPoints: number;
  totalPoints: number;
  correct: boolean;
  /** Long-answer marking: how the answer did and the one change worth the most marks. */
  summary?: string;
  /** A figure in the answer could not be seen by the marker, so it was marked on the writing. */
  figureNote?: string;
  /** Timed writing: a few specific corrections ("Yo vivir" → "Yo vivo", and why). */
  corrections?: WritingCorrection[];
  /** Conjugation tables: the mark for each cell. */
  cells?: CellMark[];
  /** Language answers right but for an accent: "Watch the accent: está". */
  note?: string;
  /** Coding parts: how the answer was marked, and per test, line or cell. */
  code?: CodeMarking;
  /**
   * "Recover your last mark" (lib/mark-recovery.ts): tries used, the first
   * try's score (what is on record), and whether the offer is still open.
   * The server reads `open` from the saved draft: the copilot keeps to hints
   * while a mark can still be won back.
   */
  recovery?: { attempts: number; first: number; open: boolean };
}

export interface CodeMarking {
  /** "tests": run in the browser; "reasoning": Java / pseudocode, worked through by the marker; "exact": predict / trace. */
  gradedBy: "tests" | "reasoning" | "exact" | "simulator";
  tests?: { passed: boolean }[];
  /** Predict: per expected line, right or not. */
  lines?: boolean[];
  expectedOutput?: string;
  /** Trace: [row][col]. */
  cells?: ("right" | "wrong" | "empty")[][];
  /** LMC: each check run in the simulator. */
  checks?: { passed: boolean; got: number[]; error?: string }[];
}

export interface WritingCorrection {
  original: string;
  corrected: string;
  note: string;
}

/** One cell of a marked conjugation table. */
export interface CellMark {
  pronoun: string;
  given: string;
  expected: string;
  /** "accent": right but for an accent (accepted, flagged); "skipped": an optional cell left empty. */
  verdict: "exact" | "accent" | "wrong" | "skipped";
  note: string;
}

/** A conjugation table: a verb, a tense and the pronoun grid (some cells given). */
export interface ConjugationTable {
  verb: string;
  meaning?: string;
  tense?: string;
  /** ISO 639-1 code ("es"). */
  language?: string;
  rows: ConjugationRow[];
}

export interface ConjugationRow {
  pronoun: string;
  answer: string;
  /** Shown filled in. */
  given?: boolean;
  /** Not required (vosotros where the course says so). */
  optional?: boolean;
  /** Other correct written forms. */
  alternatives?: string[];
}


export type CodeKind = "write" | "predict" | "fix" | "complete" | "trace";
export type CodeLanguage = "python" | "java" | "pseudocode";

/** One test a write / fix / complete answer is checked against. */
export interface CodeTest {
  /** A call whose value is compared ("add(2, 3)"), in the question's language. */
  call?: string;
  /** The expected value, as written in the language ("5"). */
  expected?: string;
  /** Input typed into the program. */
  stdin?: string;
  /** What the program prints for that input. */
  stdout?: string;
}

/**
 * A coding question (inference-backend coding_questions.py). The reference
 * solution was run against its own tests before it was served.
 */
export interface CodeQuestion {
  kind: CodeKind;
  language: CodeLanguage;
  /** Pseudocode: the board's style ("aqa", "ocr", "cie", "ib"). */
  style?: string;
  /** Python write / fix / complete: run in the browser against the tests. */
  runnable: boolean;
  /** The starter, the code to read, the buggy code or the code with ____ gaps. */
  code: string;
  solution: string;
  entry?: string;
  tests: CodeTest[];
  /** Predict: what the code really prints. */
  expectedOutput?: string;
  /** Input the program reads while it runs (predict, trace). */
  stdin?: string;
  /** Trace tables: the columns and the rows the code really produces. */
  trace?: { columns: string[]; rows: string[][] };
  explanation: string;
  hint?: string;
}

/** A timed piece of writing: how long, how much, in which language. */
export interface WritingBrief {
  language?: string;
  languageName?: string;
  level?: string;
  minWords?: number;
  maxWords?: number;
}

export interface WorksheetPart {
  label: string;
  prompt: string;
  /** mcq and essay come from practice papers. */
  type: "text" | "numeric" | "true_false" | "mcq" | "essay" | "conjugation" | "code" | "lmc";
  /** "code" parts: the coding question (write, predict, fix, complete, trace). */
  code?: CodeQuestion;
  /** "lmc" parts: a Little Man Computer exercise (a validated JSON spec; run in the built-in simulator). */
  lmc?: LmcSpec;
  /** "conjugation" parts: the verb table to fill in. */
  table?: ConjugationTable;
  /** Language parts: other correct written forms. */
  alternatives?: string[];
  /** mcq: the four options (the answer is the letter A-D). */
  options?: string[];
  /** The command term the part opens with (practice papers). */
  commandTerm?: string;
  answer?: string;
  userAnswer?: string;
  marks?: number;
  /** How much to write ("One line of working and the answer"). */
  answerGuide?: string;
  /** A nudge for a stuck student; never the answer. */
  hint?: string;
  /** The first step of a full-marks answer, written out. */
  firstStep?: string;
  /** The full-marks answer with working, shown after an attempt or a skip. */
  workedAnswer?: string;
  markScheme?: MarkScheme;
  /** Backing relational `WorksheetQuestion` row for progress tracking. */
  worksheetQuestionId?: string;
}

export interface WorksheetStep {
  title: string;
  intro?: string;
  figure?: WorksheetFigure;
  /** LLM-generated static figures (graph / image / static html diagram). */
  figures?: ReadingFigure[];
  /** Practice papers: the section this question is in ("Section A"). */
  section?: string;
  /** Practice papers: sources or documents the question is on. */
  sources?: WorksheetSource[];
  parts: WorksheetPart[];
}

export interface WorksheetSource {
  label: string;
  attribution?: string;
  text: string;
}

/** A practice paper's cover: written in a board's exam format, never a real past paper. */
export interface PaperInfo {
  id?: string;
  board?: string;
  name: string;
  minutes?: number;
  calculator?: boolean | null;
  instructions?: string[];
  sections?: { name: string; instructions?: string }[];
  totalMarks?: number;
}

export interface WorksheetContent {
  type: "worksheet";
  /**
   * "long_answer": one exam-style extended response, shown by LongAnswerActivity.
   * "timed_writing": a piece of writing against a timer (same activity, with the timer and corrections).
   * "conjugation": verb tables, shown by ConjugationActivity.
   * "coding": coding questions, shown by CodingActivity.
   */
  format?: "long_answer" | "timed_writing" | "conjugation" | "coding";
  /** Coding: the language the questions are in. */
  language?: CodeLanguage;
  /** Timed writing (and timed essay practice): the timer the student starts, in minutes. */
  timeLimitMinutes?: number;
  /** Timed writing: suggested length and language. */
  writing?: WritingBrief;
  /** Language content: the language being learnt ("es"). */
  targetLanguage?: string;
  /** The accent helper row for that language ("á é í ó ú ñ ü"). */
  accents?: string;
  source?: { file: string; generatedByAi?: boolean };
  /** Set when this worksheet is a whole practice paper. */
  paper?: PaperInfo;
  steps: WorksheetStep[];
}

export interface InteractiveContent {
  type: "interactive";
  componentType: string;
  config: Record<string, unknown>;
  completed: boolean;
}

export interface VocabRecallContent {
  type: "vocab_recall";
  terms: {
    term: string;
    definition: string;
    result: boolean | null;
    /** Backing relational `Flashcard` row for SRS progress tracking. */
    flashcardId?: string;
  }[];
}

export interface ClozeContent {
  type: "cloze";
  passages: {
    textWithBlanks: string;
    answers: string[];
    userAnswers?: string[];
    /** Backing relational `Flashcard` rows (one per blank) for SRS tracking. */
    flashcardIds?: string[];
  }[];
}

/** Speaking practice (the turns live on the server's SpeakingConversation). */
export interface SpeakingActivityContent {
  type: "speaking";
  language?: string | null;
  level?: string;
  topic?: string;
}

export interface ExplainAloudContent {
  type: "explain_aloud";
  prompt: string;
  keyPoints: string[];
  completed: boolean;
}

export type MaterialType = "note" | "pdf" | "audio" | "slides";

export interface Material {
  id: string;
  workspaceId: string;
  type: MaterialType;
  title: string;
  preview?: string;
  pages?: number;
  durationSeconds?: number;
  sizeLabel?: string;
  analyzed?: boolean;
  /** Persisted server-side pipeline status; survives worker restarts. */
  analysisStatus?: "NOT_ANALYZED" | "QUEUED" | "ANALYZING" | "ANALYZED" | "FAILED";
  analysisError?: string | null;
  updatedAt: string;
}

export interface Workspace {
  id: string;
  title: string;
  description?: string;
  icon: string;
  color: string;
  /** Generated cover illustration (transparent landscape, object on the right). */
  coverUrl?: string;
  /**
   * Which cover family the server stored for the subject (picked once by a
   * model, the course or the learner). Absent: the app's own name rules.
   */
  subjectFamily?: SubjectFamily;
  /**
   * The catalog course the subject follows; null when it follows none.
   * Absent: an older server that does not say (ask `course.progress`).
   */
  courseId?: string | null;
  course?: string;
  folderId?: string;
  sessions: StudySession[];
  materials: Material[];
  totalProgress: number;
  lastStudied?: string;
  createdAt: string;
  sharedBy?: string;
  members?: WorkspaceMember[];
}

export interface WorkspaceMember {
  id: string;
  name: string;
  color: string;
}

export interface Folder {
  id: string;
  name: string;
  color: string;
  workspaces: Workspace[];
  folders?: Folder[];
  parentId?: string;
}
