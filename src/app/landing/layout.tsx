import type { Metadata } from "next";
import { LandingShell } from "./shell";
import { defaultDescription, defaultTitle, landingOgImages } from "@/lib/seo";

export const metadata: Metadata = {
  title: {
    default: "Turn PDFs & Notes into Study Sessions, Flashcards & Quizzes",
    template: "%s | Scribe",
  },
  description:
    "Upload your notes, slides, or PDFs. Scribe turns them into flashcards, quizzes, worksheets, and readings — organised into study sessions inside each subject, built from your own course material, with a planner that fits them around your week.",
  openGraph: {
    title: "Scribe — AI Study Tool for Students",
    images: landingOgImages,
  },
  // Same card, title and description as the site default; only the image differs.
  twitter: {
    card: "summary_large_image",
    title: defaultTitle,
    description: defaultDescription,
    images: landingOgImages.map((i) => i.url),
  },
};

export default function LandingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <LandingShell>{children}</LandingShell>;
}
