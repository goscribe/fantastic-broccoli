import type { Metadata } from "next";
import { absoluteUrl, jsonLdScriptProps, landingOgImages } from "@/lib/seo";
import { landingWrap } from "@/components/design/landing-page";
import { getCourses } from "@/lib/notes-public/data";
import { CORE_GRADES, CORE_MATRIX, type CalcCourse } from "@/lib/grade-calc";
import { GRADE_LANDING_PATH } from "@/lib/quiz-intent";
import { cn } from "@/lib/utils";
import { GradeCalculator } from "./calculator";

// The catalogue (for "start a check on this course") is refreshed hourly, like the public notes.
export const revalidate = 3600;

const title = "IB Grade Calculator: Points out of 45, and What You Need for Your Target";
const description =
  "Add up your IB Diploma points out of 45 with the TOK and Extended Essay core points, see which failing conditions apply, and work out the score you need on your last exam for any course.";

export const metadata: Metadata = {
  // The root layout's template adds "| Scribe".
  title,
  description,
  alternates: { canonical: GRADE_LANDING_PATH },
  openGraph: {
    url: absoluteUrl(GRADE_LANDING_PATH),
    title: "Grade calculator: IB points and what you need | Scribe",
    description,
    images: landingOgImages,
  },
  twitter: {
    card: "summary_large_image",
    title: "Grade calculator: IB points and what you need | Scribe",
    description,
    images: landingOgImages.map((i) => i.url),
  },
};

const FAQS: { q: string; a: string }[] = [
  {
    q: "How are IB Diploma points counted?",
    a: "Each of your six subjects is graded from 1 to 7, so the subjects give at most 42 points. HL and SL grades count the same towards the total. Theory of Knowledge and the Extended Essay add up to 3 more points through the core matrix, which makes 45 the maximum.",
  },
  {
    q: "What is the IB core points matrix?",
    a: "Theory of Knowledge and the Extended Essay are each graded A to E, and the pair of grades gives 0 to 3 bonus points. Two As or an A with a B give 3. An E in either one gives no points and means the diploma isn't awarded. The full table is below.",
  },
  {
    q: "What do you need to pass the IB Diploma?",
    a: "At least 24 points, and none of the failing conditions: an E in TOK or the Extended Essay, a grade 1 in any subject, a grade 2 three or more times, a grade 3 or below four or more times, fewer than 12 points at HL (the best three count if you take four HL subjects), or fewer than 9 points at SL (5 if you take two SL subjects). CAS must also be completed, and there must be no N grade or academic misconduct.",
  },
  {
    q: "Does a D in both TOK and the Extended Essay fail the diploma?",
    a: "No. Under the current matrix a D in both gives 0 core points but is not a failing condition on its own. Only an E in either one is.",
  },
  {
    q: "How does the \"what do I need\" calculator work?",
    a: "Your final grade is the weighted average of the work already marked and what's left. The score you need on what's left is (target × total weight − your average × weight done) ÷ weight left. The answer is rounded up to one decimal so it's never short. If the weights you enter don't add up to 100%, they're treated as the whole grade.",
  },
  {
    q: "Can it tell me the grade boundaries?",
    a: "No. Boundaries are set after each exam session and differ by subject and year, so this page doesn't guess them. Enter the percentage your school or board uses for the grade you want, and treat predicted grades as estimates, not results.",
  },
  {
    q: "Is what I type saved?",
    a: "Only in this browser, so your numbers are there when you come back. Nothing you type into the calculators is sent to Scribe.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
};

/** The catalogue's courses, trimmed to what the browser needs; none when the API is down (the page still works). */
async function calcCourses(): Promise<CalcCourse[]> {
  try {
    const list = await getCourses();
    return list.map(({ id, title, board, subject }) => ({ id, title, board, subject }));
  } catch {
    return [];
  }
}

function CoreMatrixTable() {
  const grades = CORE_GRADES;
  return (
    <div className="mt-4 max-w-[460px] overflow-x-auto">
      <table className="w-full border-collapse text-center text-ui">
        <caption className="sr-only">IB core points: Theory of Knowledge grade by Extended Essay grade</caption>
        <thead>
          <tr>
            <th scope="col" className="p-2 text-left text-small font-bold text-muted-foreground">
              TOK \ EE
            </th>
            {grades.map((g) => (
              <th key={g} scope="col" className="p-2 font-extrabold">
                {g}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grades.map((tok) => (
            <tr key={tok} className="border-t border-border">
              <th scope="row" className="p-2 text-left font-extrabold">
                {tok}
              </th>
              {grades.map((ee) => {
                const v = CORE_MATRIX[tok][ee];
                return (
                  <td key={ee} className={cn("p-2 font-bold", v === null && "text-rose")}>
                    {v === null ? "Fail" : v}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function GradeCalculatorPage() {
  const courses = await calcCourses();
  return (
    <>
      <script {...jsonLdScriptProps(faqJsonLd)} />
      <section className={cn(landingWrap, "pb-12 pt-6 sm:pb-16 sm:pt-10")} aria-labelledby="gc-title">
        <h1 id="gc-title" className="text-balance text-[clamp(32px,8.6vw,40px)] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[52px]">
          Grade calculator
        </h1>
        <p className="mt-3 max-w-[640px] text-read text-muted-foreground">
          Add up your IB Diploma points out of 45, or work out what you need on your last exam for any course. The example below is filled in: change it to your own grades.
        </p>
        <nav aria-label="Calculators" className="mt-4 flex flex-wrap gap-x-5 text-ui font-bold">
          <a href="#ib" className="inline-flex min-h-11 items-center underline decoration-border-strong underline-offset-4 hover:decoration-foreground">
            IB points out of 45
          </a>
          <a href="#need" className="inline-flex min-h-11 items-center underline decoration-border-strong underline-offset-4 hover:decoration-foreground">
            What do I need?
          </a>
        </nav>
        <div className="mt-6 sm:mt-8">
          <GradeCalculator courses={courses} />
        </div>
      </section>

      <section className="border-t border-border" aria-labelledby="gc-faq">
        <div className={cn(landingWrap, "max-w-[820px] py-12 sm:py-16")}>
          <h2 id="gc-faq" className="text-balance text-[28px] font-extrabold leading-[1.08] tracking-[-0.02em] sm:text-[38px]">
            Questions about IB points and targets
          </h2>
          <div className="mt-6 divide-y divide-border border-y border-border">
            {FAQS.map((f, i) => (
              <details key={f.q} className="group" open={i < 2}>
                <summary className="cursor-pointer list-none py-4 text-[16.5px] font-extrabold marker:content-none [&::-webkit-details-marker]:hidden">
                  <span className="flex min-h-7 items-center justify-between gap-4">
                    {f.q}
                    <span aria-hidden className="text-[22px] font-semibold leading-none text-muted-foreground transition group-open:rotate-45">
                      +
                    </span>
                  </span>
                </summary>
                <div className="pb-5">
                  <p className="max-w-[640px] text-read text-muted-foreground">{f.a}</p>
                  {i === 1 && <CoreMatrixTable />}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
