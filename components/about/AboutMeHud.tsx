"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motionEngine, prefersReducedMotion } from "@/lib/motion/engine";
import { RESUME_PUBLIC_PATH } from "@/lib/assets-public";
import { smoothScrollTo } from "@/lib/motion/scrollTo";
import { trackEvent } from "@/lib/analytics/client";
import { siteConfig } from "@/data/site";
import { skills } from "@/data/skills";
import { education } from "@/data/education";
import { projects } from "@/data/projects";

/**
 * Portrait asset. The file is not in the repository yet, so everything below
 * is built to look finished without it: `onError` swaps in the vector
 * silhouette and the frame keeps its exact proportions either way.
 */
const PORTRAIT_SRC = "/images/huzaifa-portrait.png";

/**
 * Refresh priority for this section.
 *
 * CapabilitiesSection (03) runs at 2 and the Selected Work reel (04) at 1,
 * because both insert or consume pinned height that everything below them is
 * measured against. About Me adds no pin and no spacer, so it refreshes last
 * at 0 and can never shift an upstream calculation.
 */
const REFRESH_PRIORITY = 0;

/**
 * Tech stack, resolved from `data/skills.ts` by id rather than retyped here.
 *
 * Looking the names up keeps this list honest: if a skill is renamed or
 * removed from the single source of truth, it changes or disappears here too
 * instead of lingering as a stale hardcoded string.
 */
const FEATURED_SKILL_IDS = [
  "nextjs",
  "react",
  "typescript",
  "javascript",
  "gsap",
  "csharp",
  "dotnet",
  "rest",
  "sqlserver",
  "flutter",
] as const;

/**
 * Brand marks.
 *
 * Every logo is an inline vector, so a pill can never render with a missing
 * icon: there is no network request to fail and nothing to 404. Text-based
 * marks (TS, JS, C#, .NET, GSAP) use <text> rather than hand-traced letter
 * paths because vector text stays crisp at any size and keeps the markup
 * readable. The brand colours are the official ones - that is what makes
 * each chip recognisable at a glance against the dark glass.
 */
const LOGO_CLASS = "h-4 w-4 shrink-0";

function LogoNext() {
  return (
    <svg viewBox="0 0 24 24" className={LOGO_CLASS} aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#ffffff" />
      <path d="M8.1 16.9V7.4l8.1 10" stroke="#0a0a0a" strokeWidth="1.7" fill="none" />
      <path d="M15.6 7.4v7.1" stroke="#0a0a0a" strokeWidth="1.7" fill="none" />
    </svg>
  );
}

function LogoReact() {
  return (
    <svg viewBox="0 0 24 24" className={LOGO_CLASS} aria-hidden="true">
      <circle cx="12" cy="12" r="2.1" fill="#61DAFB" />
      <g fill="none" stroke="#61DAFB" strokeWidth="1.1">
        <ellipse cx="12" cy="12" rx="10.2" ry="3.9" />
        <ellipse cx="12" cy="12" rx="10.2" ry="3.9" transform="rotate(60 12 12)" />
        <ellipse cx="12" cy="12" rx="10.2" ry="3.9" transform="rotate(120 12 12)" />
      </g>
    </svg>
  );
}

function BrandSquare({ fill, label, color, x = 12, size = 11.5 }: {
  fill: string;
  label: string;
  color: string;
  x?: number;
  size?: number;
}) {
  return (
    <svg viewBox="0 0 24 24" className={LOGO_CLASS} aria-hidden="true">
      <rect x="1" y="1" width="22" height="22" rx="3" fill={fill} />
      <text
        x={x}
        y="17.2"
        textAnchor="middle"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fontSize={size}
        fontWeight="700"
        fill={color}
      >
        {label}
      </text>
    </svg>
  );
}

function LogoTypeScript() {
  return <BrandSquare fill="#3178C6" label="TS" color="#ffffff" />;
}

function LogoJavaScript() {
  return <BrandSquare fill="#F7DF1E" label="JS" color="#1a1a1a" />;
}

function LogoGsap() {
  return <BrandSquare fill="#88CE02" label="G" color="#0d1117" size={12.5} />;
}

function LogoCSharp() {
  return <BrandSquare fill="#68217A" label="C#" color="#ffffff" x={11.5} />;
}

function LogoDotNet() {
  return (
    <svg viewBox="0 0 24 24" className={LOGO_CLASS} aria-hidden="true">
      <rect x="1" y="1" width="22" height="22" rx="3" fill="#512BD4" />
      <circle cx="5.1" cy="16.3" r="1.4" fill="#ffffff" />
      <text
        x="14.4"
        y="17.2"
        textAnchor="middle"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fontSize="10"
        fontWeight="700"
        fill="#ffffff"
      >
        NET
      </text>
    </svg>
  );
}

function LogoRestApi() {
  return (
    <svg
      viewBox="0 0 24 24"
      className={LOGO_CLASS}
      fill="none"
      stroke="#22d3ee"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8.4 4.5C6 4.5 6 8 6 9.4c0 1.4-1 2.6-2.4 2.6 1.4 0 2.4 1.2 2.4 2.6 0 1.4 0 4.9 2.4 4.9" />
      <path d="M15.6 4.5C18 4.5 18 8 18 9.4c0 1.4 1 2.6 2.4 2.6-1.4 0-2.4 1.2-2.4 2.6 0 1.4 0 4.9-2.4 4.9" />
      <path d="M12 11.9h.01" />
    </svg>
  );
}

function LogoSqlServer() {
  return (
    <svg viewBox="0 0 24 24" className={LOGO_CLASS} aria-hidden="true">
      <g fill="none" stroke="#CC2927" strokeWidth="1.6">
        <ellipse cx="12" cy="5.6" rx="7.6" ry="2.9" />
        <path d="M4.4 5.6v12.8c0 1.6 3.4 2.9 7.6 2.9s7.6-1.3 7.6-2.9V5.6" />
        <path d="M4.4 12c0 1.6 3.4 2.9 7.6 2.9s7.6-1.3 7.6-2.9" />
      </g>
    </svg>
  );
}

function LogoFlutter() {
  return (
    <svg viewBox="0 0 24 24" className={LOGO_CLASS} aria-hidden="true">
      <path d="M14.3 1.3L3.3 12.3l3.4 3.4L21.1 1.3z" fill="#47C5FB" />
      <path d="M14.1 12.5L8.3 18.3l3.4 3.4 3.4-3.4 5.8-5.8z" fill="#47C5FB" />
      <path d="M11.7 21.7l2.6 2.6h6.6l-5.8-5.8z" fill="#00569E" />
      <path d="M8.3 18.3l5.8-5.8h6.6l-5.8 5.8z" fill="#00B5F8" />
    </svg>
  );
}

/** Skill id -> brand mark. Every featured id above has an entry. */
const BRAND_LOGOS: Record<string, () => React.JSX.Element> = {
  nextjs: LogoNext,
  react: LogoReact,
  typescript: LogoTypeScript,
  javascript: LogoJavaScript,
  gsap: LogoGsap,
  csharp: LogoCSharp,
  dotnet: LogoDotNet,
  rest: LogoRestApi,
  sqlserver: LogoSqlServer,
  flutter: LogoFlutter,
};

const stack = FEATURED_SKILL_IDS.map((id) => {
  const skill = skills.find((item) => item.id === id);
  const Logo = BRAND_LOGOS[id];
  if (!skill || !Logo) return null;
  return { id: skill.id, name: skill.name, Logo };
}).filter(
  (item): item is { id: string; name: string; Logo: () => React.JSX.Element } =>
    item !== null,
);

/**
 * Metric cards.
 *
 * Every figure is derived from site data rather than invented: the experience
 * string is `siteConfig.experienceSummary` split at " of ", the project count
 * is the real length of `data/projects.ts`, and the location is
 * `siteConfig.location` abbreviated with `siteConfig.country`.
 */
const [experienceValue, experienceLabel] = (() => {
  const parts = siteConfig.experienceSummary.split(" of ");
  return parts.length === 2
    ? [parts[0], parts[1]]
    : [siteConfig.experienceSummary, "Development Experience"];
})();

const stats = [
  { value: experienceValue, label: experienceLabel },
  {
    value: `${projects.length} Projects`,
    label: "Shipped & Tested",
  },
  {
    value: `${siteConfig.location.split(",")[0]}, ${siteConfig.country}`,
    label: "Base Location",
  },
] as const;

/**
 * Vector stand-in used when the portrait PNG is missing or fails to decode.
 * Deliberately a flat cyber silhouette rather than a photo-like placeholder,
 * so it reads as intentional art direction instead of a broken asset.
 */
function PortraitFallback() {
  return (
    <svg
      viewBox="0 0 320 400"
      className="h-full w-full"
      role="img"
      aria-label="Portrait placeholder silhouette"
      preserveAspectRatio="xMidYMax meet"
    >
      <defs>
        <linearGradient id="mhkFallbackBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(34,211,238,0.30)" />
          <stop offset="70%" stopColor="rgba(14,116,144,0.16)" />
          <stop offset="100%" stopColor="rgba(14,116,144,0)" />
        </linearGradient>
      </defs>
      <circle
        cx="160"
        cy="132"
        r="62"
        fill="url(#mhkFallbackBody)"
        stroke="rgba(34,211,238,0.45)"
        strokeWidth="1.5"
      />
      <path
        d="M40 400c0-70 54-118 120-118s120 48 120 118z"
        fill="url(#mhkFallbackBody)"
        stroke="rgba(34,211,238,0.45)"
        strokeWidth="1.5"
      />
      <path
        d="M118 300v100M202 300v100"
        stroke="rgba(34,211,238,0.18)"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function AboutMeHud({
  headingLevel = "h2",
  resumeAvailable,
}: {
  headingLevel?: "h1" | "h2";
  resumeAvailable: boolean;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [portraitFailed, setPortraitFailed] = useState(false);

  const Heading = headingLevel;

  /**
   * Route in-page jumps through Lenis.
   *
   * Lenis owns the scroll position while it runs, so a plain hash navigation
   * lands as an instant jump that Lenis then overwrites on its next frame -
   * the page arrives, but with none of the glide every other control on the
   * site has. `smoothScrollTo` is the app's existing wrapper around the live
   * instance (the Projects skip button uses the same one) and falls back to
   * native smooth scrolling when Lenis is not running.
   *
   * The href is left intact so the link still works without JS, survives a
   * middle-click or cmd-click, and - on /about, where these sections do not
   * exist - simply navigates home instead of being swallowed here.
   */
  const handleAnchor = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>, selector: string) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      if (!document.querySelector(selector)) return;
      event.preventDefault();
      // -1px so the target lands flush under the sticky navbar.
      smoothScrollTo(selector, { duration: 1.5, offset: -1 });
      window.history.replaceState(null, "", selector);
    },
    [],
  );

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    // Nothing is hidden before this check, so a reduced-motion visitor simply
    // keeps the fully painted section.
    if (prefersReducedMotion()) return;

    const gsap = motionEngine();

    const ctx = gsap.context(() => {
      const frame = section.querySelector<HTMLElement>("[data-about-frame]");
      const blocks = gsap.utils.toArray<HTMLElement>("[data-about-reveal]");

      // One trigger drives both columns, so the portrait and the copy can
      // never drift apart or fire on two different scroll positions.
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: "top 80%",
          once: true,
          refreshPriority: REFRESH_PRIORITY,
        },
      });

      if (frame) {
        tl.fromTo(
          frame,
          { x: -32, opacity: 0 },
          { x: 0, opacity: 1, duration: 0.85, ease: "power3.out", force3D: true },
          0,
        );
      }

      if (blocks.length) {
        tl.fromTo(
          blocks,
          { y: 24, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.75,
            stagger: 0.08,
            ease: "power3.out",
            force3D: true,
            // Transforms are dropped once the reveal is done so nothing in
            // this section keeps a matrix on it while the visitor scrolls.
            clearProps: "transform",
          },
          0.12,
        );
      }
    }, section);

    return () => {
      ctx.revert();
      ScrollTrigger.refresh();
    };
  }, []);

  const credential = education[0];

  return (
    <section
      ref={sectionRef}
      id="about"
      className="relative w-full overflow-hidden border-b border-white/10 bg-transparent px-6 py-24 sm:px-12 lg:px-16 lg:py-32"
    >
      {/*
        Float keyframes are declared locally instead of in globals.css so this
        section stays self-contained and the shared stylesheet is untouched.
        The names are prefixed to guarantee they cannot collide.
      */}
      <style>{`
        @keyframes mhkHudFloatA { 0%,100% { transform: translate3d(0,0,0); } 50% { transform: translate3d(0,-7px,0); } }
        @keyframes mhkHudFloatB { 0%,100% { transform: translate3d(0,0,0); } 50% { transform: translate3d(0,6px,0); } }
        .mhk-float-a { animation: mhkHudFloatA 6.5s ease-in-out infinite; }
        .mhk-float-b { animation: mhkHudFloatB 7.5s ease-in-out infinite; }
        .mhk-float-c { animation: mhkHudFloatA 8s ease-in-out infinite 0.8s; }
        @media (prefers-reduced-motion: reduce) {
          .mhk-float-a, .mhk-float-b, .mhk-float-c { animation: none; }
        }
      `}</style>

      {/* Architectural grid. Faint enough to read as texture, not as a table. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(34,211,238,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(34,211,238,0.04)_1px,transparent_1px)] bg-[size:64px_64px]"
      />
      {/* Ambient teal wash, centred on the left-hand portrait column. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_28%_50%,rgba(34,211,238,0.14),transparent_55%)]"
      />

      {/*
        Two explicit tracks instead of a 12-column span.

        `lg:col-span-5` of a 12-column grid is a fixed ~40.8% share of the
        usable width, so below about 1360px the COLUMN was the binding
        constraint and the frame's max-width never applied: on a 1280px
        viewport the track is 447px, which is why raising max-w from 440 to
        480 moved the rendered frame by 7px and looked like nothing had
        happened.

        At lg the split is ratio-based so it keeps degrading smoothly on
        smaller laptops. From 2xl, where there is room to spare, the left
        track is a hard px ceiling rather than a proportional share, so every
        pixel the frame does not use goes to the text instead of being
        swallowed by the column.

        Both numbers move with the frame. Below ~1300px the track, not
        max-width, is what sizes the frame, so trimming only the max-width
        would have changed nothing at all on a 1024-1280 laptop - the same
        way the earlier 440->480 bump did nothing. The ratio went 1.15 ->
        1.26 (a 5% smaller left share) and the 2xl ceiling 540 -> 513 so the
        5% reduction actually lands at every width.
      */}
      <div className="relative mx-auto grid max-w-[1380px] grid-cols-1 items-center gap-12 lg:grid-cols-[1fr_1.26fr] lg:gap-14 2xl:grid-cols-[minmax(0,513px)_minmax(0,1fr)]">
        {/* ============ LEFT: SCI-FI HUD PORTRAIT FRAME ============ */}
        <div className="min-w-0">
          <div
            data-about-frame
            className="relative mx-auto flex aspect-[4/4.6] w-full max-w-[490px] items-end justify-center xl:max-w-[513px]"
          >
            {/*
              Chamfered glass backing. The clip-path notches all four corners;
              the SVG border below traces the identical polygon so the stroke
              lands exactly on the cut edge instead of near it.

              The chamfer is expressed as a percentage, not a pixel length,
              because the SVG outline's chamfer is 26 units of a 440x506
              viewBox and therefore scales with the rendered box. A fixed 26px
              only matched at exactly 440px wide: it was already ~6.7px adrift
              on a 327px mobile column and would have drifted 2.4px the other
              way at the new 480px. 26/440 = 5.91% and 26/506 = 5.14% track the
              SVG at every width, so the stroke sits on the cut edge at any
              size.
            */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[linear-gradient(160deg,rgba(14,34,52,0.55),rgba(6,15,26,0.78))] backdrop-blur-xl [clip-path:polygon(0_5.14%,5.91%_0,94.09%_0,100%_5.14%,100%_94.86%,94.09%_100%,5.91%_100%,0_94.86%)]"
            />

            {/* Orbital ring, rear half: passes behind the shoulders. */}
            <svg
              aria-hidden="true"
              viewBox="0 0 440 506"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 z-0 h-full w-full"
            >
              <defs>
                <linearGradient id="cyanOrbitGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="rgba(34,211,238,0)" />
                  <stop offset="35%" stopColor="rgba(34,211,238,0.75)" />
                  <stop offset="70%" stopColor="rgba(103,232,249,0.5)" />
                  <stop offset="100%" stopColor="rgba(34,211,238,0)" />
                </linearGradient>
                <filter id="cyanOrbitGlow" x="-25%" y="-25%" width="150%" height="150%">
                  <feGaussianBlur stdDeviation="3.2" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <ellipse
                cx="220"
                cy="332"
                rx="186"
                ry="62"
                transform="rotate(-13 220 332)"
                fill="none"
                stroke="url(#cyanOrbitGrad)"
                strokeWidth="1.5"
                filter="url(#cyanOrbitGlow)"
                opacity="0.55"
              />
            </svg>

            {/* Portrait sits between the two halves of the ring. */}
            <div className="relative z-10 flex h-full w-full items-end justify-center overflow-visible">
              {/*
                Only the portrait scales — the enclosure, strokes, ring,
                reticles and badges are all siblings of this node and are
                untouched by it. `origin-bottom` makes the extra size grow
                upward out of the bottom rim instead of outward in every
                direction, so the torso stays seated where it was and the
                head gains the height. The scale was dialled back from 1.22
                to 1.14 (-6.6%) to sit the portrait a little lower and
                smaller inside the frame; combined with the frame's own -5%
                that is about -11% of rendered portrait, with the bottom
                still anchored on the rim by origin-bottom.

                scale and the mask are already relative, so they track the
                frame on their own. The pop-out above the bezel was not: it
                was a fixed -24px, which would have become a visually smaller
                lip as the frame grew. A vertical margin percentage resolves
                against the containing block's WIDTH, so -5.45% is 24px at the
                old 440 and 26.2px at the new 480 - the same lip, in
                proportion, at any width.
              */}
              <div className="relative -mt-[5.45%] h-full w-full origin-bottom scale-[1.14] [mask-image:linear-gradient(to_bottom,black_82%,transparent_100%)]">
                {portraitFailed ? (
                  <PortraitFallback />
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={PORTRAIT_SRC}
                    alt="Muhammad Huzaifa Khan"
                    loading="lazy"
                    decoding="async"
                    onError={() => setPortraitFailed(true)}
                    className="h-full w-full object-contain object-bottom"
                  />
                )}
              </div>
            </div>

            {/* Orbital ring, front half: crosses in front of the lower torso. */}
            <svg
              aria-hidden="true"
              viewBox="0 0 440 506"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 z-20 h-full w-full"
            >
              <path
                d="M38 356 a186 62 -13 0 0 364 -48"
                fill="none"
                stroke="url(#cyanOrbitGrad)"
                strokeWidth="1.5"
                filter="url(#cyanOrbitGlow)"
                opacity="0.9"
                transform="rotate(-13 220 332)"
              />
            </svg>

            {/*
              Precision frame: the chamfer outline, inner ruler ticks and the
              two corner reticles. Drawn in one SVG at a 1:1 user-unit scale
              (non-uniform `preserveAspectRatio` would smear the stroke).
            */}
            <svg
              aria-hidden="true"
              viewBox="0 0 440 506"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 z-30 h-full w-full"
            >
              <polygon
                points="0,26 26,0 414,0 440,26 440,480 414,506 26,506 0,480"
                fill="none"
                stroke="rgba(34,211,238,0.55)"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
              {/* Vertical ruler ticks on both inner edges. */}
              {Array.from({ length: 19 }).map((_, i) => {
                const y = 60 + i * 21;
                const long = i % 4 === 0;
                return (
                  <g key={y} stroke="rgba(34,211,238,0.38)" strokeWidth="1">
                    <line x1="10" y1={y} x2={long ? 24 : 17} y2={y} vectorEffect="non-scaling-stroke" />
                    <line x1="430" y1={y} x2={long ? 416 : 423} y2={y} vectorEffect="non-scaling-stroke" />
                  </g>
                );
              })}
              {/* Concentric target reticles, upper corners. */}
              <g fill="none" stroke="rgba(34,211,238,0.5)" strokeWidth="1" vectorEffect="non-scaling-stroke">
                <circle cx="54" cy="46" r="11" />
                <circle cx="54" cy="46" r="4.5" />
                <line x1="54" y1="30" x2="54" y2="38" />
                <line x1="54" y1="54" x2="54" y2="62" />
                <circle cx="386" cy="46" r="11" />
                <circle cx="386" cy="46" r="4.5" />
                <line x1="370" y1="46" x2="378" y2="46" />
                <line x1="394" y1="46" x2="402" y2="46" />
              </g>
            </svg>

            {/*
              Floating micro-HUD badges.

              Edge offsets are percentages of the frame width rather than
              fixed px, so each badge keeps the same overhang whatever the
              frame measures: -2.73% is the old 12px at 440 and 13.1px at 480,
              -1.82% is the old 8px at 440 and 8.7px at 480. Vertical anchors
              were already percentages. This also makes small screens safer -
              the overhang shrinks with the column instead of staying 12px
              while the frame narrows, so nothing reaches the section's
              overflow clip.
            */}
            <div
              aria-hidden="true"
              className="mhk-float-a absolute left-[-2.73%] top-[16%] z-40 rounded-xl border border-cyan-300/25 bg-slate-900/70 p-2.5 shadow-lg backdrop-blur-md"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="text-cyan-300">
                <circle cx="12" cy="12" r="2.2" fill="currentColor" />
                <g stroke="currentColor" strokeWidth="1.1" fill="none">
                  <ellipse cx="12" cy="12" rx="10" ry="4.3" />
                  <ellipse cx="12" cy="12" rx="10" ry="4.3" transform="rotate(60 12 12)" />
                  <ellipse cx="12" cy="12" rx="10" ry="4.3" transform="rotate(120 12 12)" />
                </g>
              </svg>
            </div>

            <div
              aria-hidden="true"
              className="mhk-float-b absolute right-[-2.73%] top-[47%] z-40 rounded-xl border border-cyan-300/25 bg-slate-900/70 px-3 py-2.5 shadow-lg backdrop-blur-md"
            >
              <svg width="20" height="16" viewBox="0 0 24 20" fill="none" className="text-cyan-300/90">
                <g stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
                  <line x1="3" y1="4" x2="15" y2="4" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                  <line x1="3" y1="16" x2="11" y2="16" />
                </g>
              </svg>
            </div>

            <div
              aria-hidden="true"
              className="mhk-float-c absolute right-[-1.82%] bottom-[13%] z-40 grid h-10 w-10 place-items-center rounded-xl border border-cyan-300/25 bg-slate-900/70 shadow-lg backdrop-blur-md"
            >
              <span className="font-mono text-base font-semibold leading-none text-white">N</span>
            </div>
          </div>
        </div>

        {/* ============ RIGHT: CONTENT ARCHITECTURE ============ */}
        {/*
          `min-w-0` matters here: a grid item defaults to min-width:auto, so
          the max-content width of the marquee track would force this column
          wider than its 7/12 share and push the page into horizontal
          overflow. This lets the column stay at its track size and clip.
        */}
        <div className="min-w-0">
          <div data-about-reveal>
            <span className="inline-flex items-center gap-2.5 rounded-full border border-cyan-400/25 bg-cyan-950/50 px-4 py-1.5 font-mono text-xs uppercase tracking-[0.22em] text-cyan-300">
              <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
              05 / About Me
            </span>
          </div>

          {/*
            The heading carries no `text-*` utility on purpose. `app/globals.css`
            sets a font-size on bare `h1`/`h2` OUTSIDE any @layer, and unlayered
            rules beat Tailwind's layered utilities, so a size class on the
            element itself is silently dropped. The spans are the size carriers.
          */}
          <Heading data-about-reveal className="mt-5 text-balance">
            <span className="block text-[2.25rem] font-black uppercase leading-[1.03] tracking-tight text-white sm:text-[3rem] xl:text-[3.55rem]">
              Crafting Systems That
            </span>
            <span className="block text-[2.25rem] font-black uppercase leading-[1.03] tracking-tight text-cyan-400 drop-shadow-[0_0_24px_rgba(34,211,238,0.28)] sm:text-[3rem] xl:text-[3.55rem]">
              Think, Build, and Scale.
            </span>
          </Heading>

          <p
            data-about-reveal
            className="mt-6 text-base font-medium leading-relaxed text-slate-100 sm:text-lg"
          >
            I am a full-stack developer based in {siteConfig.location}, with{" "}
            {siteConfig.experienceSummary.toLowerCase()} across frontend and backend
            technologies. I specialize in Next.js, React, TypeScript, and modern web
            development, and I bring hands-on software testing experience into how I build
            reliable, user-focused products.
          </p>

          <p
            data-about-reveal
            className="mt-3.5 text-sm leading-[1.7] text-slate-300/85 sm:text-[15px]"
          >
            I enjoy working at the intersection of product thinking, clean implementation,
            and practical quality. My current work as a .NET Developer at{" "}
            {siteConfig.company} complements previous Next.js and React experience at
            Hudasoft. I care about building software that is responsive, maintainable, and
            useful—then checking that it actually behaves the way people expect it to
            behave.
          </p>

          {/*
            Tech stack marquee.

            The track holds the same set twice and the keyframe travels
            exactly -50%, so the second set lands precisely where the first
            began and the loop has no seam. The spacing is a right margin on
            each chip rather than a `gap` on the track: a gap would add one
            extra gap between the two sets but not after the last chip, so
            -50% would land half a gap out and the loop would visibly stutter
            once per cycle. A margin belongs to the chip, so both sets measure
            identically.

            `data-about-reveal` is on the masked viewport, never on the
            animating track, so the GSAP entrance and the CSS marquee are
            writing transforms to two different elements.
          */}
          <div
            data-about-reveal
            className="relative mt-7 w-full overflow-hidden py-1 [mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)]"
          >
            <div className="animate-tech-marquee">
              <div data-marquee-group className="flex shrink-0">
                {stack.map((item) => (
                  <span
                    key={item.id}
                    className="mr-3 inline-flex shrink-0 items-center gap-2.5 rounded-lg border border-white/10 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-slate-200 backdrop-blur-md transition-colors hover:border-cyan-400/45 hover:text-white sm:text-[13px]"
                  >
                    <item.Logo />
                    <span>{item.name}</span>
                  </span>
                ))}
              </div>
              {/* Duplicate set: hidden from assistive tech so the list is
                  announced once, and hidden outright under reduced motion. */}
              <div
                data-marquee-group
                data-marquee-clone
                aria-hidden="true"
                className="flex shrink-0"
              >
                {stack.map((item) => (
                  <span
                    key={`${item.id}-clone`}
                    className="mr-3 inline-flex shrink-0 items-center gap-2.5 rounded-lg border border-white/10 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-slate-200 backdrop-blur-md transition-colors hover:border-cyan-400/45 hover:text-white sm:text-[13px]"
                  >
                    <item.Logo />
                    <span>{item.name}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Metric stat cards */}
          <div data-about-reveal className="mt-8 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-white/10 bg-slate-900/65 p-4 backdrop-blur-md"
              >
                <p className="text-lg font-semibold leading-tight text-white">{stat.value}</p>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>

          {/*
            Education is kept because this component is the only place on the
            site that renders it — dropping it in the redesign would have
            quietly deleted real content.
          */}
          {credential ? (
            <p
              data-about-reveal
              className="mt-5 font-mono text-[11px] uppercase tracking-[0.16em] text-slate-400/80"
            >
              <span className="text-cyan-300/70">Education</span> — {credential.credential} ·{" "}
              {credential.institution} · {credential.startYear}
              {credential.endYear !== credential.startYear ? `–${credential.endYear}` : ""}
            </p>
          ) : null}

          {/* CTAs */}
          <div data-about-reveal className="mt-8 flex flex-wrap items-center gap-4">
            {resumeAvailable ? (
              <a
                href={RESUME_PUBLIC_PATH}
                download="Huzaifa-Khan-Resume.pdf"
                onClick={() => trackEvent("resume_download")}
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-950 shadow-[0_0_24px_rgba(255,255,255,0.22)] transition-all hover:bg-cyan-50"
              >
                Download Resume
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 3v12" />
                  <path d="M7 11l5 5 5-5" />
                  <path d="M5 21h14" />
                </svg>
              </a>
            ) : (
              /*
                The PDF is not published yet (`public/resume/` holds only a
                README), so a download link would 404. This routes to the
                resume section, which already explains the status — the same
                honest fallback ResumePreview uses.
              */
              <Link
                href="/#resume"
                onClick={(event) => handleAnchor(event, "#resume")}
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-950 shadow-[0_0_24px_rgba(255,255,255,0.22)] transition-all hover:bg-cyan-50"
              >
                View Resume
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7 17L17 7" />
                  <path d="M8 7h9v9" />
                </svg>
              </Link>
            )}

            <Link
              href="/#contact"
              onClick={(event) => handleAnchor(event, "#contact")}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-900/80 px-6 py-3 text-sm font-medium text-white transition-all hover:border-cyan-400/50"
            >
              Let&rsquo;s Collaborate
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h13" />
                <path d="M12 5l7 7-7 7" />
              </svg>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
