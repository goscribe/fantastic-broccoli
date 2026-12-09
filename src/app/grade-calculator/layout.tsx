import { LandingShell } from "../landing/shell";

/** The grade calculator wears the /landing pages' frame (header, footer, styles). */
export default function GradeCalculatorLayout({ children }: { children: React.ReactNode }) {
  return <LandingShell>{children}</LandingShell>;
}
