import { resumePdfExists } from "@/lib/assets";
import { AboutMeHud } from "./AboutMeHud";

/**
 * About Me (Section 05).
 *
 * This stays a server component for one reason: `resumePdfExists()` reads the
 * filesystem, so the resume CTA can be wired to the real PDF when it is
 * published and fall back gracefully while it is not. The interactive HUD
 * layout below it is the client half.
 *
 * `headingLevel` is still honoured because this component has two mount
 * points — `app/page.tsx` renders it as an `h2` beneath Selected Work, and
 * `app/about/page.tsx` renders it as the `h1` of the standalone route.
 */
export function AboutPreview({ headingLevel = "h2" }: { headingLevel?: "h1" | "h2" }) {
  return <AboutMeHud headingLevel={headingLevel} resumeAvailable={resumePdfExists()} />;
}
