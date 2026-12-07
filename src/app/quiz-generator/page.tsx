import type { Metadata } from "next";
import Link from "next/link";
import { absoluteUrl, landingOgImages } from "@/lib/seo";
import { LandingCta, landingTextLink, landingWrap } from "@/components/design/landing-page";
import { Cat, Mock, MockScreen, QuestionMock, type CatPose } from "@/components/design/landing-mocks";
import { QUIZ_LANDING_PATH, QUIZ_SIGNUP_HREF } from "@/lib/quiz-intent";
import { cn } from "@/lib/utils";
import { QuizGoogleButton, QuizSignupLink, QuizUploadBox } from "./quiz-start";

const title = "AI Quiz Generator: Turn Your Notes into a Quiz";
const description =
  "Upload a PDF, slides, a doc or a photo of your notes. Scribe writes multiple-choice questions on what's in them and tells you why each answer is right. Free to start.";

export const metadata: Metadata = {
  // The root layout's template adds "| Scribe".
  title,
  description,
  alternates: { canonical: QUIZ_LANDING_PATH },
  openGraph: {
    url: absoluteUrl(QUIZ_LANDING_PATH),
    title: "Turn your notes into a quiz | Scribe",
    description,
    images: landingOgImages,
  },
  twitter: {
    card: "summary_large_image",
    title: "Turn your notes into a quiz | Scribe",
    description,
    images: landingOgImages.map((i) => i.url),
  },
};

const STEPS: { title: string; body: string; pose: CatPose }[] = [
  {
    title: "Upload your notes",
    body: "A PDF, slides, a Word doc, or a photo of a page from your notebook.",
    pose: "book",
  },
  {
    title: "Answer 5 questions",
    body: "Multiple choice, written from what’s in your notes. After each answer you see why it’s right.",
    pose: "think",
  },
  {
    title: "Keep going",
    body: "Carry on with a full session on the same notes: readings, then more practice. Pick a time and Scribe reminds you.",
    pose: "flame",
  },
];

const NOTES_EXCERPT = [
  "Osmosis: the net movement of water across a partially permeable membrane, from higher to lower water potential.",
  "Adding solute lowers water potential. Pure water has the highest (0 kPa).",
  "In a concentrated sugar solution, water leaves a plant cell and the cell becomes plasmolysed.",
];

/** The page of notes the sample question was written from: lined paper, a heading, three lines. Decorative. */
function NotesMock() {
  return (
    <Mock label="An example page of biology notes about osmosis and water potential.">
      <MockScreen className="bg-[#fffdf6]">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[13px] font-bold text-muted-foreground">Bio notes.pdf · page 3</span>
        </div>
        <div className="mt-2 text-[18px] font-extrabold">Osmosis and water potential</div>
        <ul className="mt-3 space-y-3 text-[14.5px] leading-relaxed text-foreground/85">
          {NOTES_EXCERPT.map((line) => (
            <li key={line} className="border-b border-dashed border-border pb-3 last:border-0 last:pb-0">
              {line}
            </li>
          ))}
        </ul>
      </MockScreen>
    </Mock>
  );
}

const display2 = "text-balance text-[30px] font-extrabold leading-[1.08] tracking-[-0.02em] sm:text-[40px]";

export default function QuizGeneratorPage() {
  return (
    <>
      {/* Above the fold: the promise, Google sign-up, and the upload box. */}
      <section className={cn(landingWrap, "pb-12 pt-7 sm:pb-16 sm:pt-12")} aria-labelledby="quiz-title">
        <div className="grid items-center gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div className="max-w-[600px]">
            <h1 id="quiz-title" className="text-balance text-[clamp(34px,9.4vw,44px)] font-extrabold leading-[1.04] tracking-[-0.03em] sm:text-[56px] lg:text-[62px]">
              Turn your notes into a quiz
            </h1>
            <p className="mt-4 text-read text-muted-foreground sm:mt-5">
              Upload a PDF, slides or a photo of your notes. Scribe writes multiple-choice questions on what’s in them, and shows you why each answer is right.
            </p>
            <div className="mt-5 max-w-[420px] sm:mt-7">
              <QuizGoogleButton />
              <p className="mt-2.5 flex flex-wrap items-center gap-x-4 text-small text-muted-foreground">
                <span>Free to start · No card needed</span>
                <QuizSignupLink className="inline-flex min-h-11 items-center font-bold text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground">
                  Sign up with email
                </QuizSignupLink>
              </p>
            </div>
          </div>
          <QuizUploadBox className="w-full lg:max-w-[520px] lg:justify-self-end" />
        </div>
      </section>

      {/* Three steps. */}
      <section className="border-t border-border" aria-labelledby="quiz-steps">
        <div className={cn(landingWrap, "py-12 sm:py-16")}>
          <h2 id="quiz-steps" className={display2}>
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

      {/* A sample: a page of notes, and a question written from it. */}
      <section className="border-t border-border" aria-labelledby="quiz-sample">
        <div className={cn(landingWrap, "py-12 sm:py-16")}>
          <div className="max-w-[640px]">
            <h2 id="quiz-sample" className={display2}>
              What a question looks like
            </h2>
            <p className="mt-4 text-read text-muted-foreground">
              An example from a page of biology notes. Your questions come from your own notes, and every one shows the reason behind the answer.
            </p>
          </div>
          <div className="mt-8 grid items-start gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-8">
            <NotesMock />
            <QuestionMock />
          </div>
          <div className="mt-8 flex flex-col gap-x-6 gap-y-1.5 sm:flex-row sm:items-center">
            <QuizSignupLink className="btn-chunky inline-flex h-14 items-center justify-center bg-accent px-8 text-[17px] font-extrabold text-white hover:bg-accent-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2">
              Make a quiz from my notes
            </QuizSignupLink>
            <Link href="/login" className={cn(landingTextLink, "justify-center sm:justify-start")}>
              I already have an account
            </Link>
          </div>
        </div>
      </section>

      <LandingCta
        title="Bring tonight’s notes."
        sub="Upload them, answer 5 questions, and see what stuck."
        cta="Upload your notes"
        href={QUIZ_SIGNUP_HREF}
        note="Free to start · No card needed"
        pose="book"
      />
    </>
  );
}
