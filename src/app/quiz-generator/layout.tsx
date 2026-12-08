import { LandingShell } from "../landing/shell";

/** The search landing page wears the /landing pages' frame (header, footer, styles). */
export default function QuizGeneratorLayout({ children }: { children: React.ReactNode }) {
  return <LandingShell>{children}</LandingShell>;
}
