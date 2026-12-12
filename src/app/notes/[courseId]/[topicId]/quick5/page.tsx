import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCourse } from "@/lib/notes-public/data";
import { resolveSegment, topicPath } from "@/lib/notes-public/slug";
import { quick5Path } from "@/lib/notes-public/quick5";
import { AnonQuick5 } from "@/components/notes-public/anon-quick5";

export const revalidate = 3600;

// Rendered on first request, then cached (ISR), like the topic page above it.
export async function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ courseId: string; topicId: string }> };

/** The topic this Quick 5 is on; a non-canonical or unit slug goes to the topic's own page. */
async function resolveTopic(courseId: string, segment: string) {
  const course = await getCourse(courseId);
  if (!course) notFound();
  const match = resolveSegment(course.units, segment);
  if (!match) notFound();
  if (match.kind !== "topic") permanentRedirect(`/notes/${course.id}/${match.slug}`);
  if (!match.canonical) permanentRedirect(quick5Path(topicPath(course.id, match.topic)));
  return { course, unit: match.unit, topic: match.topic };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { courseId, topicId } = await params;
  const { course, topic } = await resolveTopic(courseId, topicId);
  const path = topicPath(course.id, topic);
  return {
    title: `Quick 5: ${course.title} ${topic.code} ${topic.name}`,
    description: `Five quick questions on ${course.title} ${topic.code} ${topic.name}, with your score and what you got wrong. Free, no sign-up.`,
    // The notes page is the one to rank; this is its interactive step.
    alternates: { canonical: path },
    robots: { index: false, follow: true },
  };
}

/**
 * "Start a Quick 5" from a public notes page, for a visitor with no account:
 * five of the topic's checked questions, the score and the mistakes, then
 * "sign up to save your mistakes" (components/notes-public/anon-quick5.tsx).
 */
export default async function NotesQuick5Page({ params }: Params) {
  const { courseId, topicId } = await params;
  const { course, topic } = await resolveTopic(courseId, topicId);
  const path = topicPath(course.id, topic);
  const legacySignup = `/signup?from=notes&course=${encodeURIComponent(course.id)}&topic=${encodeURIComponent(topic.id)}`;
  // A topic behind the paid gate: only its preview is public, so the old way in.
  if (topic.locked) redirect(legacySignup);
  return (
    <div className="mx-auto w-full max-w-[720px] px-4 pb-12 pt-3 sm:px-6 sm:pt-5">
      <Link href={path} className="inline-flex min-h-11 items-center gap-1.5 text-ui font-extrabold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> {topic.code} {topic.name}
      </Link>
      <header className="mt-2">
        <p className="text-ui font-extrabold text-muted-foreground">{course.title}</p>
        <h1 className="mt-1 text-balance text-[28px] font-black leading-[1.06] text-foreground sm:text-[36px]">
          Quick 5: {topic.name}
        </h1>
        <p className="mt-2 text-read font-semibold text-foreground/75">Five questions, easy to hard. No account needed.</p>
      </header>
      <div className="mt-6">
        <AnonQuick5
          courseId={course.id}
          topicId={topic.id}
          level={topic.hlOnly ? "HL" : undefined}
          topicName={`${topic.code} ${topic.name}`}
          topicHref={path}
          backHref={quick5Path(path)}
          legacySignupHref={legacySignup}
        />
      </div>
    </div>
  );
}
