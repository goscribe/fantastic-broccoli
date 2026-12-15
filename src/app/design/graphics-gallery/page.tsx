"use client";

import type { ReactNode } from "react";
import { WorksheetActivity } from "@/components/session/worksheet-activity";
import { LongAnswerMarked } from "@/components/session/long-answer-activity";
import { FeedbackCard } from "@/components/session/feedback-card";
import { ItemDots, MarkBadge, MarkIcon, type ItemState } from "@/components/session/play-ui";
import { Donut, Gauge, Ring, WeekBars } from "@/components/design/charts";
import { T } from "@/components/design/tokens";
import { MasteryRadar } from "@/components/graphics/mastery-radar";
import { WorksheetFigureCard } from "@/components/graphics/worksheet-figures";
import { NoteGraph } from "@/components/notes/note-graph";
import { SketchFigure } from "@/components/my-notes/sketch-figure";
import { FigureView, ReadingBody } from "@/components/session/reading-activity";
import { MarkdownText } from "@/components/ui/markdown-text";
import { Mascot, type MascotPose } from "@/components/rewards/mascot";
import { FigureArt, FlashcardsArt, GuideArt, WorksheetArt } from "@/components/graphics/bank-art";
import { AudioArt, NoteArt, PdfArt, SessionArt, SlidesArt, UploadArt } from "@/components/graphics/material-art";
import { PasteTextArt, TypeTopicArt, UploadNotesArt } from "@/components/graphics/own-notes-art";
import { SKETCH_FIXTURES } from "@/lib/sketch-fixtures";
import { GENERATED_FIGURE_FIXTURES } from "@/lib/generated-figure-fixtures";
import { MARK_STYLE, markDisplay, ringFill, type MarkTone } from "@/lib/mark-display";
import type { PartMarking, ReadingContent, SessionActivity, WorksheetContent } from "@/types";
import { SessionFeel, SessionMomentum, type SessionFeelController } from "@/components/session/session-feel";

/**
 * Every graphic surface in fixed states, for the visual regression suite
 * (e2e/visual/graphics.spec.ts) and for eyeballing. Synthetic data only, no
 * network: nothing here calls the API. Each block carries `data-gfx` so the
 * suite can screenshot it on its own. /design is a dev-only route.
 */

const TONES: MarkTone[] = ["correct", "partial", "wrong", "unanswered"];
const LONG = "States that the resultant horizontal force on the ball is zero throughout the flight, so by Newton's first law its horizontal velocity component stays constant at 12.0 m s⁻¹ (accept: no horizontal acceleration; ignore air resistance)";

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section data-gfx={id} className="rounded-2xl border border-border bg-white p-4 sm:p-5">
      <h2 className="mb-3 text-small font-extrabold text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function part(label: string, marks: number, prompt: string) {
  return {
    label,
    prompt,
    type: "text" as const,
    answer: "Water moves out of the cell by osmosis.",
    marks,
    markScheme: { points: Array.from({ length: marks }, (_, i) => ({ point: 1, requirements: `Point ${i + 1}` })), totalPoints: marks },
  };
}

function marking(points: [number, number, string][], feedback = ""): PartMarking {
  const achieved = points.reduce((s, [a]) => s + a, 0);
  const total = points.reduce((s, [, p]) => s + p, 0);
  return {
    points: points.map(([a, p, r]) => ({ point: p, requirements: r, achievedPoints: a, feedback: a < p ? feedback : "" })),
    achievedPoints: achieved,
    totalPoints: total,
    correct: achieved >= total,
  } as PartMarking;
}

const MARKED_PARTS: { id: string; title: string; marks: number; marking: PartMarking | null; prompt?: string }[] = [
  { id: "ws-correct", title: "Worksheet part · full marks (3/3)", marks: 3, marking: marking([[1, 1, "Water moves out by osmosis."], [1, 1, "From higher to lower water potential."], [1, 1, "The cell shrinks (crenates)."]]) },
  { id: "ws-partial", title: "Worksheet part · part marks (2/4, one point half earned)", marks: 4, marking: marking([[1, 1, "Water moves out by osmosis."], [0.5, 1, "Names the solution as hypertonic to the cytoplasm."], [0.5, 1, "Quotes Ψ = Ψs + Ψp."], [0, 1, "Cell volume decreases."]], "Say 'hypertonic to the cytoplasm', not just 'hypertonic'.") },
  { id: "ws-wrong", title: "Worksheet part · no marks (0/2)", marks: 2, marking: marking([[0, 2, "Water moves out of the cell by osmosis."]], "Water moves out, not in.") },
  { id: "ws-unanswered", title: "Worksheet part · not answered yet", marks: 2, marking: null },
  { id: "ws-long", title: "Worksheet part · long labels (1/2)", marks: 2, marking: marking([[1, 1, LONG], [0, 1, `${LONG}; and states that gravity gives a constant vertical acceleration of 9.81 m s⁻² downwards.`]], LONG), prompt: `${LONG}. Explain why the path is a parabola. [2]` },
];

function MarkedPart({ id, title, marks, marking: m, prompt }: (typeof MARKED_PARTS)[number]) {
  const content: WorksheetContent = {
    type: "worksheet",
    steps: [{ title: "Osmosis", parts: [part("a", marks, prompt ?? `Explain why a red blood cell shrinks in 0.3 M NaCl. [${marks}]`)] }],
  } as unknown as WorksheetContent;
  const draft = m
    ? { stepIndex: 0, answers: { "0-0": "Water leaves the cell by osmosis because the solution is hypertonic, so the cell shrinks." }, markings: { "0-0": m }, checkedSteps: { 0: true }, skipped: {}, drawings: {}, help: {} }
    : { stepIndex: 0, answers: {}, markings: {}, checkedSteps: {}, skipped: {}, drawings: {}, help: {} };
  return (
    <Block id={id} title={title}>
      <WorksheetActivity activityId={`gallery-${id}`} content={content} draft={draft} onComplete={() => {}} mark={async () => m!} />
    </Block>
  );
}

/** A worksheet question's stem and the diagram drawn for it, in the frame the session player shows figures in. */
function GeneratedFigure({ id, kind, question, figure }: (typeof GENERATED_FIGURE_FIXTURES)[number]) {
  return (
    <Block id={id} title={`Generated diagram · ${kind}`}>
      <div className="text-ui text-foreground"><MarkdownText text={question} /></div>
      <FigureView figure={figure} />
    </Block>
  );
}

const RADAR = [
  { topic: "Cells", proficiency: 92 },
  { topic: "Osmosis and water potential", proficiency: 55 },
  { topic: "Enzymes", proficiency: 0 },
  { topic: "Genetics", proficiency: null },
  { topic: "Ecology", proficiency: 100 },
  { topic: "Respiration", proficiency: 30 },
];

const READING: ReadingContent = {
  type: "reading",
  completed: false,
  text:
    "## Projectile motion\n\nThe horizontal distance is $x = v_x t$ and the time of flight is $t=\\sqrt{\\frac{2h}{g}}$.\n\n[[figure:f1]]\n\n$$\\frac{9\\times8\\times7\\times6}{4!} = 126$$\n\n| Quantity | Symbol | Value |\n| --- | --- | --- |\n| Launch speed | $v_x$ | 12.0 m s⁻¹ |\n| Height | $h$ | 45.0 m |\n| Time | $t$ | 3.03 s |",
  figures: [
    {
      id: "f1",
      type: "html",
      title: "Path of the ball",
      html: '<svg viewBox="0 0 360 200" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="system-ui" font-size="13"><line x1="40" y1="170" x2="340" y2="170" stroke="#6B7280" stroke-width="2"/><line x1="40" y1="20" x2="40" y2="170" stroke="#6B7280" stroke-width="2"/><path d="M40 30 Q 190 40 300 170" fill="none" stroke="#3B82F6" stroke-width="3"/><text x="190" y="192" text-anchor="middle">horizontal distance x / m</text><text x="46" y="16">height h / m</text><text x="300" y="186" text-anchor="middle">36.4</text></svg>',
    },
  ],
} as unknown as ReadingContent;

const POSES: MascotPose[] = ["wave", "cheer", "flame", "pencil", "book", "think", "trophy", "sleep"];

export default function GraphicsGallery() {
  const dots: ItemState[] = ["right", "wrong", "right", "done", "todo", "todo"];
  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-col gap-5 px-4 py-6 sm:px-6" data-gallery-ready>
      <h1 className="text-2xl font-extrabold">Graphics gallery</h1>

      <Block id="mark-icons" title="Marks · tick, part, cross, not marked">
        <div className="grid grid-cols-4 gap-3 text-center text-small font-bold">
          {TONES.map((tone) => (
            <div key={tone} className="flex flex-col items-center gap-2" data-tone={tone}>
              <MarkIcon tone={tone} />
              <MarkIcon tone={tone} size="md" />
              {tone !== "unanswered" && <MarkBadge ok={tone === "correct"} tone={tone} />}
              <span className={MARK_STYLE[tone].text}>{tone}</span>
            </div>
          ))}
        </div>
      </Block>

      <Block id="score-rings" title="Scores · 0%, part, 100%, not marked">
        <div className="flex flex-wrap items-center gap-6">
          {([[0, 6], [4, 6], [6, 6], [null, 6]] as [number | null, number][]).map(([a, t]) => {
            const d = markDisplay(a, t);
            const colour = { green: T.green, amber: T.amber, red: T.red, grey: T.text3 }[d.colour];
            return (
              <div key={`${a}`} className="flex items-center gap-3" data-tone={d.tone}>
                <Ring pct={ringFill(a, t)} size={64} stroke={10} color={colour}>
                  <span className="text-[15px] font-bold tabular-nums">{d.label}</span>
                </Ring>
                <MarkIcon tone={d.tone} />
              </div>
            );
          })}
        </div>
      </Block>

      <Block id="feedback-correct" title="Result · right">
        <FeedbackCard ok title="Correct!" message="Water leaves the cell by osmosis." primary="Next question" onPrimary={() => {}} />
      </Block>
      <Block id="feedback-partial" title="Result · part marks">
        <FeedbackCard ok={false} tone="partial" title="2 of 4 marks" message="Add 'hypertonic to the cytoplasm'." primary="Next question" onPrimary={() => {}} />
      </Block>
      <Block id="feedback-wrong" title="Result · wrong, long title">
        <FeedbackCard
          ok={false}
          title="Not quite: the answer was the hypertonic solution, not the isotonic one"
          message={<MarkdownText text={"0.3 M is hypertonic to the cytoplasm ($\\Psi$ is lower outside), so water leaves the cell."} />}
          note="Saved to Mistakes"
          primary="Next question"
          onPrimary={() => {}}
          aside={{ label: "Why?", onClick: () => {} }}
        />
      </Block>

      {MARKED_PARTS.map((p) => (
        <MarkedPart key={p.id} {...p} />
      ))}

      <Block id="long-answer" title="Long answer · marked 3/6 with a half-earned point">
        <LongAnswerMarked
          answer="Enzymes are biological catalysts. Above the optimum the active site changes shape so the substrate no longer fits."
          marking={marking([[1, 1, "Enzymes are biological catalysts."], [1, 1, "Active site changes shape (denatures) above the optimum."], [0.5, 2, "Explains collisions and kinetic energy below the optimum."], [0.5, 2, "Substrate no longer complementary to the active site."]], "Mention kinetic energy and enzyme-substrate collisions.")}
          onContinue={() => {}}
        />
      </Block>

      <Block id="progress-dots" title="Progress · item dots">
        <ItemDots states={dots} current={4} className="!w-64" />
      </Block>

      <Block id="charts" title="Charts · gauge, donut, rings, week bars">
        <div className="flex flex-wrap items-end gap-6">
          <Gauge pct={0} value="0%" label="Accuracy" />
          <Gauge pct={1} value="100%" label="Accuracy" />
          <Donut parts={[[0.5, T.green], [0.25, T.amber], [0.25, T.red]]}><span className="text-[13px] font-bold">12</span></Donut>
          <Ring pct={0.4} size={56}><span className="text-[12px] font-bold">40%</span></Ring>
          <div className="w-64"><WeekBars mins={[0, 12, 25, 40, 18, 0, 0]} /></div>
        </div>
      </Block>

      <Block id="radar" title="Mastery radar · 0, part, 100, never studied, long topic">
        <div className="mx-auto max-w-[400px]"><MasteryRadar data={RADAR} /></div>
      </Block>

      <Block id="figure-worksheet" title="Question figures · built-in worksheet diagrams">
        <div className="grid gap-3 sm:grid-cols-2">
          {["energy-levels", "ionization-trend", "atom-shells"].map((f) => (
            <WorksheetFigureCard key={f} data={{ figure: f, title: f.replace(/-/g, " "), caption: "Synthetic caption" }} />
          ))}
        </div>
      </Block>

      <Block id="figure-graph" title="Question figures · graph from spec (native SVG)">
        <NoteGraph
          title="Velocity against time"
          graph={{ xLabel: "time t / s", yLabel: "velocity v / m s⁻¹", bounds: { left: 0, right: 10, bottom: 0, top: 30 }, expressions: [{ latex: "y=3x", label: null }, { latex: "(5,15)", label: "(5, 15)" }] }}
        />
      </Block>

      <Block id="figure-sketch" title="Question figures · sketch from spec">
        <SketchFigure sketch={SKETCH_FIXTURES[0].sketch} title={SKETCH_FIXTURES[0].name} alt="AD-AS diagram" />
      </Block>

      <Block id="figure-reading" title="Question figures · SVG figure, KaTeX and a table in a reading">
        <ReadingBody content={READING} />
      </Block>

      <Block id="cats" title="Cat poses">
        <div className="grid grid-cols-4 gap-4 sm:grid-cols-8">
          {POSES.map((p) => (
            <div key={p} className="flex flex-col items-center gap-1">
              <Mascot pose={p} outfit={null} className="h-[72px]" />
              <span className="text-caption font-bold text-muted-foreground">{p}</span>
            </div>
          ))}
        </div>
      </Block>

      <Block id="illustrations" title="Illustrations · materials, bank, own notes">
        <div className="grid grid-cols-4 gap-4 sm:grid-cols-7 [&>*]:h-16 [&>*]:w-full">
          <PdfArt /><NoteArt /><AudioArt /><SlidesArt /><SessionArt /><UploadArt />
          <WorksheetArt /><FlashcardsArt /><GuideArt /><FigureArt />
          <UploadNotesArt /><PasteTextArt /><TypeTopicArt />
        </div>
      </Block>

      {/* Last on the page, so the blocks above keep their place (and their baselines). */}
      {GENERATED_FIGURE_FIXTURES.map((f) => (
        <GeneratedFigure key={f.id} {...f} />
      ))}

      {/* The session's momentum row (session-feel.tsx), in fixed states: a run's bigger moment early in the plan, "Back on track" late in it (the words move to the cat's other side), and a wrong answer (no words). */}
      <Block id="momentum-row" title="Session momentum row · 3 in a row, back on track, after a wrong answer">
        <div className="flex flex-col gap-3">
          <SessionFeel value={feelFixture({ kind: "milestone", n: 3 }, "pleased", 0.6)}>
            <SessionMomentum activities={momentumPlan(1)} activeIndex={1} />
          </SessionFeel>
          <SessionFeel value={feelFixture({ kind: "back", n: 0 }, "pleased", 0.5)}>
            <SessionMomentum activities={momentumPlan(3)} activeIndex={3} />
          </SessionFeel>
          <SessionFeel value={feelFixture(null, "encouraging", 0.25)}>
            <SessionMomentum activities={momentumPlan(2)} activeIndex={2} />
          </SessionFeel>
        </div>
      </Block>
    </div>
  );
}

/** A five-step plan with every step before `open` finished. */
const momentumPlan = (open: number): SessionActivity[] => ["Read", "Quiz", "Cards", "Worksheet", "Quiz"].map((title, order) => ({
  id: `momentum-${order}`,
  sessionId: "gallery",
  type: "mcq",
  title,
  order,
  status: order < open ? "completed" : "pending",
  estimatedMinutes: 3,
  content: { type: "mcq", questions: [] },
}));
const still = () => {};
/** A momentum row frozen in one state (no timers, nothing flies), the open activity `fraction` of the way through. */
function feelFixture(moment: NonNullable<SessionFeelController["view"]["chip"]>["moment"] | null, mood: SessionFeelController["view"]["cat"]["mood"], fraction: number): SessionFeelController {
  return {
    api: { answer: still, progress: still, earn: still, refund: still, settle: still },
    view: {
      run: moment?.kind === "milestone" ? moment.n : 0,
      chip: moment ? { moment, id: 1, leaving: false } : null,
      cat: { mood, big: false, id: 1 },
      fractions: Object.fromEntries(momentumPlan(0).map((a) => [a.id, fraction])),
      landed: 0,
      flying: 0,
      held: 0,
      landings: 0,
      counter: still,
    },
  };
}
