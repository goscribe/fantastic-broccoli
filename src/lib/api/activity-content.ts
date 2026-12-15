import { MAX_LIVE_VISUALS_PER_READING } from "../visual-sandbox";
import { codeQuestion } from "../coding/code-question";
import { lmcSpec } from "../coding/lmc";
import type {
  ActivityContent,
  ActivityType,
  ClozeContent,
  ConjugationTable,
  ComprehensionContent,
  ComprehensionEvaluation,
  ExplainAloudContent,
  FlashcardContent,
  InteractiveContent,
  MarkScheme,
  McqContent,
  McqQuestion,
  PaperInfo,
  ReadingContent,
  ReadingFigure,
  VocabRecallContent,
  WorksheetContent,
  WorksheetPart,
  WorksheetStep,
  WritingBrief,
} from "@/types";

/**
 * Normalizes activity `content` JSON blobs coming off the wire into the
 * discriminated `ActivityContent` shapes the UI renders.
 *
 * The blobs are LLM-generated (plan generation and the artifact bank) and use
 * snake_case with slightly different structures per source — e.g. MCQs may be
 * a single flat `{question, options, correct_index}` object or a
 * `{questions: [...]}` pool, cloze passages arrive as `{text, gaps}`, vocab
 * decks as `{cards}`. Progress fields the UI writes back (userAnswer, known,
 * evaluations, …) are preserved, so normalization is idempotent.
 */

type Raw = Record<string, unknown>;

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown, fallback = 0): number =>
  typeof v === "number" ? v : fallback;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Raw =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {};

function mcqQuestion(raw: Raw): McqQuestion {
  // The question's own figures travel with it ("The graph shows…", options that are pictures).
  const figures = arr(raw.figures)
    .map((f) => normalizeFigure(obj(f)))
    .filter((f): f is ReadingFigure => f !== null);
  return {
    question: str(raw.question),
    options: arr(raw.options).map(str),
    correctIndex: num(raw.correctIndex ?? raw.correct_index),
    explanation: str(raw.explanation),
    ...(figures.length > 0 ? { figures } : {}),
    userAnswer:
      typeof raw.userAnswer === "number" ? raw.userAnswer : undefined,
    sourceFlashcardId:
      typeof raw.sourceFlashcardId === "string"
        ? raw.sourceFlashcardId
        : undefined,
    bankRef: bankRef(raw.bankRef),
    difficulty: raw.difficulty === "easy" || raw.difficulty === "medium" || raw.difficulty === "hard" ? raw.difficulty : undefined,
    sourceNumber: typeof raw.sourceNumber === "number" ? raw.sourceNumber : undefined,
  };
}

function bankRef(v: unknown): McqQuestion["bankRef"] {
  const r = obj(v);
  return typeof r.artifactId === "string" && typeof r.index === "number"
    ? { artifactId: r.artifactId, index: r.index }
    : undefined;
}

function normalizeMcq(raw: Raw): McqContent {
  const questions =
    arr(raw.questions).length > 0
      ? arr(raw.questions).map((q) => mcqQuestion(obj(q)))
      : typeof raw.question === "string"
        ? [mcqQuestion(raw)]
        : [];
  const pending = typeof raw.pendingQuestions === "number" && raw.pendingQuestions > 0 ? Math.floor(raw.pendingQuestions) : 0;
  return {
    type: "mcq",
    questions,
    ...(pending ? { pendingQuestions: pending } : {}),
    ...(typeof raw.source === "string" ? { source: raw.source } : {}),
  };
}

function normalizeComprehension(raw: Raw): ComprehensionContent {
  return {
    type: "comprehension_check",
    originalText: str(raw.originalText ?? raw.original_text ?? raw.text),
    userRewrites: arr(raw.userRewrites).map(str),
    evaluations: arr(raw.evaluations).map(
      (e) => obj(e) as unknown as ComprehensionEvaluation,
    ),
    passedAt: typeof raw.passedAt === "string" ? raw.passedAt : undefined,
    ...(str(raw.question)
      ? {
          question: str(raw.question),
          options: arr(raw.options).map(str).filter(Boolean),
          answerIndex: typeof raw.answerIndex === "number" ? raw.answerIndex : -1,
          keyPoints: arr(raw.keyPoints).map(str).filter(Boolean),
          modelAnswer: str(raw.modelAnswer) || undefined,
        }
      : {}),
  };
}

function normalizeFlashcards(raw: Raw): FlashcardContent {
  return {
    type: "flashcard_review",
    cards: arr(raw.cards).map((c) => {
      const card = obj(c);
      return {
        front: str(card.front),
        back: str(card.back),
        known: typeof card.known === "boolean" ? card.known : null,
        flashcardId:
          typeof card.flashcardId === "string" ? card.flashcardId : undefined,
      };
    }),
  };
}

function normalizeFigure(raw: Raw): ReadingFigure | null {
  const type = str(raw.type);
  if (type === "graph") {
    const expressions = arr(raw.expressions)
      .map((e) => {
        const expr = obj(e);
        return {
          latex: str(expr.latex),
          label: typeof expr.label === "string" ? expr.label : null,
        };
      })
      .filter((e) => e.latex);
    if (expressions.length === 0) return null;
    return {
      id: str(raw.id),
      type: "graph",
      title: str(raw.title),
      xLabel: str(raw.xLabel),
      yLabel: str(raw.yLabel),
      expressions,
    };
  }
  if (type === "image") {
    const url = str(raw.url);
    if (!url) return null;
    return {
      id: str(raw.id),
      type: "image",
      url,
      caption: str(raw.caption),
    };
  }
  if (type === "visual") {
    const fallbackSvg = str(raw.fallbackSvg);
    const alt = str(raw.alt);
    if (!fallbackSvg && !alt) return null;
    return {
      id: str(raw.id),
      type: "visual",
      kind: str(raw.kind) === "interactive" ? "interactive" : "3d",
      title: str(raw.title),
      alt,
      libs: arr(raw.libs).filter((l): l is string => typeof l === "string"),
      code: str(raw.code),
      fallbackSvg,
      fallbackPng: str(raw.fallbackPng) || undefined,
    };
  }
  if (type === "html") {
    const html = str(raw.html);
    if (!html) return null;
    return {
      id: str(raw.id),
      type: "html",
      title: str(raw.title),
      html,
    };
  }
  return null;
}

/** Past MAX_LIVE_VISUALS_PER_READING, a reading's visuals show their static fallback. */
export function capLiveVisuals(figures: ReadingFigure[]): ReadingFigure[] {
  let live = 0;
  return figures.map((f) => (f.type === "visual" && ++live > MAX_LIVE_VISUALS_PER_READING ? { ...f, staticOnly: true } : f));
}

function normalizeReading(raw: Raw): ReadingContent {
  const figures = capLiveVisuals(
    arr(raw.figures)
      .map((f) => normalizeFigure(obj(f)))
      .filter((f): f is ReadingFigure => f !== null),
  );
  return {
    type: "reading",
    text: str(raw.text),
    figures: figures.length > 0 ? figures : undefined,
    highlights: Array.isArray(raw.highlights)
      ? (raw.highlights as ReadingContent["highlights"])
      : undefined,
    completed: raw.completed === true,
    ...readingSourceFields(raw),
  };
}

/** Source-first reading fields: mode, attribution, key points, typed blocks. */
function readingSourceFields(raw: Raw): Partial<ReadingContent> {
  const out: Partial<ReadingContent> = {};
  if (raw.mode === "source" || raw.mode === "scribe" || raw.mode === "topic") out.mode = raw.mode;
  const source = obj(raw.source);
  if (source.kind === "notes") {
    out.source = {
      kind: "notes",
      label: str(source.label) || undefined,
      documents: arr(source.documents).map(str).filter(Boolean),
      pages: arr(source.pages).filter((p): p is number => typeof p === "number"),
    };
  }
  const keyPoints = arr(raw.keyPoints).map(str).filter(Boolean);
  if (keyPoints.length > 0) out.keyPoints = keyPoints;
  const blocks = arr(raw.blocks).filter((b) => obj(b).type);
  if (blocks.length > 0) out.blocks = blocks as ReadingContent["blocks"];
  return out;
}

function markScheme(raw: unknown): MarkScheme | undefined {
  const scheme = obj(raw);
  const points = arr(scheme.points)
    .map((p) => {
      const point = obj(p);
      return {
        point: typeof point.point === "number" ? point.point : 1,
        requirements: str(point.requirements),
      };
    })
    .filter((p) => p.requirements);
  if (points.length === 0) return undefined;
  const levels = arr(scheme.levels)
    .map((l) => obj(l))
    .filter((l) => str(l.descriptor))
    .map((l) => ({
      level: typeof l.level === "number" ? l.level : 0,
      minMarks: typeof l.minMarks === "number" ? l.minMarks : 0,
      maxMarks: typeof l.maxMarks === "number" ? l.maxMarks : 0,
      descriptor: str(l.descriptor),
    }));
  return {
    points,
    totalPoints:
      typeof scheme.totalPoints === "number"
        ? scheme.totalPoints
        : points.reduce((s, p) => s + p.point, 0),
    ...(levels.length ? { levels } : {}),
  };
}

/** A conjugation part's verb table; undefined when it has no usable rows. */
function conjugationTable(raw: unknown): ConjugationTable | undefined {
  const t = obj(raw);
  const rows = arr(t.rows)
    .map((r) => obj(r))
    .filter((r) => str(r.pronoun) && str(r.answer))
    .map((r) => ({
      pronoun: str(r.pronoun),
      answer: str(r.answer),
      ...(r.given === true ? { given: true } : {}),
      ...(r.optional === true ? { optional: true } : {}),
      ...(arr(r.alternatives).length ? { alternatives: arr(r.alternatives).map(str).filter(Boolean) } : {}),
    }));
  if (rows.length === 0) return undefined;
  return {
    verb: str(t.verb),
    ...(str(t.meaning) ? { meaning: str(t.meaning) } : {}),
    ...(str(t.tense) ? { tense: str(t.tense) } : {}),
    ...(str(t.language) ? { language: str(t.language) } : {}),
    rows,
  };
}

function worksheetPart(raw: Raw): WorksheetPart {
  const type = str(raw.type);
  const table = type === "conjugation" ? conjugationTable(raw.table) : undefined;
  // A coding part the app cannot show (unknown kind, no code) stays a written question on its answer.
  const code = type === "code" ? codeQuestion(raw.code) : undefined;
  const lmc = type === "lmc" ? lmcSpec(raw.lmc) : null;
  // Practice papers: a multiple-choice part keeps its options (without them it is a written question).
  const optionList = type === "mcq" ? arr(raw.options).map(str).filter(Boolean) : [];
  const options = optionList.length >= 2 ? optionList : undefined;
  return {
    label: str(raw.label),
    prompt: str(raw.prompt ?? raw.question),
    type: table ? "conjugation" : code ? "code" : lmc ? "lmc" : options ? "mcq" : type === "numeric" || type === "true_false" || type === "essay" ? type : "text",
    ...(options ? { options } : {}),
    ...(table ? { table } : {}),
    ...(code ? { code } : {}),
    ...(lmc ? { lmc } : {}),
    ...(arr(raw.alternatives).length ? { alternatives: arr(raw.alternatives).map(str).filter(Boolean) } : {}),
    ...(str(raw.commandTerm) ? { commandTerm: str(raw.commandTerm) } : {}),
    answer: typeof raw.answer === "string" ? raw.answer : undefined,
    userAnswer: typeof raw.userAnswer === "string" ? raw.userAnswer : undefined,
    marks: typeof raw.marks === "number" ? raw.marks : undefined,
    ...(str(raw.answerGuide) ? { answerGuide: str(raw.answerGuide) } : {}),
    ...(str(raw.hint) ? { hint: str(raw.hint) } : {}),
    ...(str(raw.firstStep) ? { firstStep: str(raw.firstStep) } : {}),
    ...(str(raw.workedAnswer) ? { workedAnswer: str(raw.workedAnswer) } : {}),
    markScheme: markScheme(raw.markScheme ?? raw.mark_scheme),
    worksheetQuestionId:
      typeof raw.worksheetQuestionId === "string"
        ? raw.worksheetQuestionId
        : undefined,
  };
}

/** A practice paper's cover (board, time, instructions, sections); null when the worksheet is not a paper. */
function paperInfo(value: unknown): PaperInfo | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Raw;
  const name = str(raw.name);
  if (!name) return null;
  const sections = arr(raw.sections)
    .map((x) => {
      const section = obj(x);
      return { name: str(section.name), ...(str(section.instructions) ? { instructions: str(section.instructions) } : {}) };
    })
    .filter((x) => x.name);
  const instructions = arr(raw.instructions).map(str).filter(Boolean);
  return {
    ...(str(raw.id) ? { id: str(raw.id) } : {}),
    ...(str(raw.board) ? { board: str(raw.board) } : {}),
    name,
    ...(typeof raw.minutes === "number" && raw.minutes > 0 ? { minutes: raw.minutes } : {}),
    ...(typeof raw.calculator === "boolean" || raw.calculator === null ? { calculator: raw.calculator as boolean | null } : {}),
    ...(instructions.length > 0 ? { instructions } : {}),
    ...(sections.length > 0 ? { sections } : {}),
    ...(typeof raw.totalMarks === "number" && raw.totalMarks > 0 ? { totalMarks: raw.totalMarks } : {}),
  };
}

function normalizeWorksheet(raw: Raw): WorksheetContent {
  const steps: WorksheetStep[] = arr(raw.steps).map((s) => {
    const step = obj(s);
    // The question's own diagrams, sources and section travel with it: dropping them here showed
    // "the diagram shows…" with no diagram, and a source question with no sources.
    const figures = arr(step.figures)
      .map((f) => normalizeFigure(obj(f)))
      .filter((f): f is ReadingFigure => f !== null);
    const sources = arr(step.sources)
      .map((x) => {
        const source = obj(x);
        return { label: str(source.label) || "Source", ...(str(source.attribution) ? { attribution: str(source.attribution) } : {}), text: str(source.text) };
      })
      .filter((x) => x.text.trim());
    return {
      title: str(step.title ?? step.question),
      intro: typeof step.intro === "string" ? step.intro : undefined,
      figure: step.figure as WorksheetStep["figure"],
      ...(figures.length > 0 ? { figures } : {}),
      ...(str(step.section) ? { section: str(step.section) } : {}),
      ...(sources.length > 0 ? { sources } : {}),
      parts: arr(step.parts).map((p) => worksheetPart(obj(p))),
    };
  });
  const paper = paperInfo(raw.paper);
  // Coding: only when every question can be shown as one (else the plain worksheet, code in the intro).
  const coding = raw.format === "coding" && steps.length > 0 && steps.every((s) => s.parts.length > 0 && s.parts.every((p) => p.type === "code" || p.type === "lmc"));
  return {
    type: "worksheet",
    ...(raw.format === "long_answer" || raw.format === "timed_writing" || raw.format === "conjugation"
      ? { format: raw.format }
      : coding
        ? { format: "coding" as const, language: raw.language === "java" || raw.language === "pseudocode" ? raw.language : ("python" as const) }
        : {}),
    ...(typeof raw.timeLimitMinutes === "number" && raw.timeLimitMinutes > 0 ? { timeLimitMinutes: raw.timeLimitMinutes } : {}),
    ...(raw.writing && typeof raw.writing === "object" ? { writing: raw.writing as WritingBrief } : {}),
    ...(str(raw.targetLanguage) ? { targetLanguage: str(raw.targetLanguage) } : {}),
    ...(str(raw.accents) ? { accents: str(raw.accents) } : {}),
    source: raw.source as WorksheetContent["source"],
    ...(paper ? { paper } : {}),
    steps,
  };
}

function normalizeVocab(raw: Raw): VocabRecallContent {
  const entries = arr(raw.terms).length > 0 ? arr(raw.terms) : arr(raw.cards);
  return {
    type: "vocab_recall",
    terms: entries.map((t) => {
      const entry = obj(t);
      return {
        term: str(entry.term ?? entry.front),
        definition: str(entry.definition ?? entry.back),
        result: typeof entry.result === "boolean" ? entry.result : null,
        flashcardId:
          typeof entry.flashcardId === "string" ? entry.flashcardId : undefined,
      };
    }),
  };
}

function normalizeCloze(raw: Raw): ClozeContent {
  if (arr(raw.passages).length > 0) {
    return {
      type: "cloze",
      passages: arr(raw.passages).map((p) => {
        const passage = obj(p);
        return {
          textWithBlanks: str(passage.textWithBlanks ?? passage.text),
          answers: arr(passage.answers).map(str),
          userAnswers: Array.isArray(passage.userAnswers)
            ? passage.userAnswers.map(str)
            : undefined,
          flashcardIds: Array.isArray(passage.flashcardIds)
            ? passage.flashcardIds.map(str)
            : undefined,
        };
      }),
    };
  }
  // Bank shape: { text, gaps: [{ index, answer }] }
  const gaps = arr(raw.gaps)
    .map(obj)
    .sort((a, b) => num(a.index) - num(b.index));
  return {
    type: "cloze",
    passages: [
      {
        textWithBlanks: str(raw.textWithBlanks ?? raw.text),
        answers: gaps.map((g) => str(g.answer)),
        flashcardIds: Array.isArray(raw.flashcardIds)
          ? raw.flashcardIds.map(str)
          : undefined,
      },
    ],
  };
}

function normalizeExplainAloud(raw: Raw): ExplainAloudContent {
  return {
    type: "explain_aloud",
    prompt: str(raw.prompt),
    keyPoints: arr(raw.keyPoints ?? raw.key_points).map(str),
    completed: raw.completed === true,
  };
}

function normalizeInteractive(raw: Raw): InteractiveContent {
  return {
    type: "interactive",
    componentType: str(raw.componentType ?? raw.component_type),
    config: obj(raw.config),
    completed: raw.completed === true,
  };
}

export function normalizeActivityContent(
  type: ActivityType,
  content: unknown,
): ActivityContent {
  const raw = obj(content);
  switch (type) {
    case "mcq":
      return normalizeMcq(raw);
    case "comprehension_check":
      return normalizeComprehension(raw);
    case "flashcard_review":
      return normalizeFlashcards(raw);
    case "reading":
      return normalizeReading(raw);
    case "worksheet":
      return normalizeWorksheet(raw);
    case "vocab_recall":
      return normalizeVocab(raw);
    case "cloze":
      return normalizeCloze(raw);
    case "explain_aloud":
      return normalizeExplainAloud(raw);
    case "interactive":
      return normalizeInteractive(raw);
    case "speaking":
      return { ...raw, type: "speaking" } as ActivityContent;
  }
}
