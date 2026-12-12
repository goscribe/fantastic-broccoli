import { LandingShell } from "../landing/shell";

/** The campaign page wears the /landing pages' frame (header, footer, styles). */
export default function MocksLayout({ children }: { children: React.ReactNode }) {
  return <LandingShell>{children}</LandingShell>;
}
