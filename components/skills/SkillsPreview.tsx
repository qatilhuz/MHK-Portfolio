"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { cn } from "@/lib/utils";
import { motionEngine, prefersReducedMotion } from "@/lib/motion/engine";
import {
  AtomGlyph,
  BackendDiagram,
  BranchGlyph,
  ContainerGlyph,
  CylinderGlyph,
  FrontendDiagram,
  OrbitalCore,
  QualityDiagram,
  ShieldCheckGlyph,
} from "./skills-visuals";

/**
 * Refresh priority for the Skills diorama.
 *
 * CapabilitiesSection runs at 2 and the Selected Work reel at 1, because both
 * insert or consume pinned height that everything below them is measured
 * against. This section adds no pin and no spacer, so it refreshes last at 0
 * and can never move an upstream calculation.
 */
const REFRESH_PRIORITY = 0;

/* ------------------------------------------------------------------ *
 * Content
 * ------------------------------------------------------------------ */

type DomainId = "frontend" | "backend" | "qa";
type FilterId = "all" | DomainId;

type BadgeTint = { edge: string; ink: string };

const TINT: Record<"cyan" | "indigo" | "emerald", BadgeTint> = {
  cyan: { edge: "bg-cyan-400/45", ink: "text-cyan-200" },
  indigo: { edge: "bg-indigo-400/45", ink: "text-indigo-200" },
  emerald: { edge: "bg-emerald-400/45", ink: "text-emerald-200" },
};

/** Short monospace wordmark used where a tech has no clean line icon. */
function TextGlyph({ children, tight = false }: { children: ReactNode; tight?: boolean }) {
  return (
    <span className={cn("font-mono font-bold leading-none tracking-tight", tight ? "text-[8px]" : "text-[11px]")}>
      {children}
    </span>
  );
}

type HexBadge = { label: string; tint: BadgeTint; glyph: ReactNode };

type DomainCard = {
  id: DomainId;
  title: string;
  badges: HexBadge[];
  pills: string[];
  microTag: string;
  diagram: ReactNode;
};

const CARDS: DomainCard[] = [
  {
    id: "frontend",
    title: "FRONTEND & 3D MOTION",
    badges: [
      { label: "Next.js", tint: TINT.cyan, glyph: <TextGlyph>N</TextGlyph> },
      { label: "React", tint: TINT.indigo, glyph: <AtomGlyph /> },
      { label: "TypeScript", tint: TINT.emerald, glyph: <TextGlyph>TS</TextGlyph> },
    ],
    pills: ["Next.js", "React", "TypeScript", "Tailwind CSS", "GSAP", "Three.js / R3F"],
    microTag: "CLIENT ARCHITECTURE",
    diagram: <FrontendDiagram />,
  },
  {
    id: "backend",
    title: "BACKEND, MOBILE & AI",
    badges: [
      { label: "Node.js", tint: TINT.emerald, glyph: <TextGlyph>JS</TextGlyph> },
      { label: "Database", tint: TINT.cyan, glyph: <CylinderGlyph /> },
      { label: "AI / API", tint: TINT.indigo, glyph: <TextGlyph tight>API</TextGlyph> },
    ],
    pills: ["Node.js", "MongoDB", "MySQL", "Flutter", "REST APIs", "LLM / Gemini API"],
    microTag: "SYSTEMS & AI INTEGRATION",
    diagram: <BackendDiagram />,
  },
  {
    id: "qa",
    title: "QUALITY & WORKFLOW",
    badges: [
      { label: "Git", tint: TINT.indigo, glyph: <BranchGlyph /> },
      { label: "QA Verified", tint: TINT.emerald, glyph: <ShieldCheckGlyph /> },
      { label: "Docker", tint: TINT.cyan, glyph: <ContainerGlyph /> },
    ],
    pills: ["Software Testing & QA", "User Flow Verification", "Git / GitHub", "Docker", "Netlify"],
    microTag: "QUALITY & RELIABILITY",
    diagram: <QualityDiagram />,
  },
];

const FOCUS_PILLS = ["3D & Motion Interfaces", "Full-Stack & Mobile", "Tested & Reliable Flows"];

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "[ All ]" },
  { id: "frontend", label: "[ Frontend & 3D ]" },
  { id: "backend", label: "[ Backend & AI ]" },
  { id: "qa", label: "[ QA & Tools ]" },
];

/* ------------------------------------------------------------------ *
 * Cursor sheen
 * ------------------------------------------------------------------ */

/**
 * Publishes the pointer position onto the hovered card as `--mx` / `--my`.
 *
 * No React state is involved — a state update per mousemove would re-render
 * the whole diorama dozens of times a second. Moves are coalesced into one
 * `requestAnimationFrame`, and the card's rect is measured inside that frame
 * so the single layout read happens at most once per frame and is never
 * stale after a scroll.
 */
function useCursorSheen() {
  const frame = useRef<number | null>(null);
  const pending = useRef<{ el: HTMLElement; clientX: number; clientY: number } | null>(null);

  useEffect(() => {
    const handle = frame;
    return () => {
      if (handle.current !== null) cancelAnimationFrame(handle.current);
    };
  }, []);

  return useCallback((event: MouseEvent<HTMLElement>) => {
    pending.current = { el: event.currentTarget, clientX: event.clientX, clientY: event.clientY };
    if (frame.current !== null) return;

    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const next = pending.current;
      if (!next) return;
      const rect = next.el.getBoundingClientRect();
      next.el.style.setProperty("--mx", `${next.clientX - rect.left}px`);
      next.el.style.setProperty("--my", `${next.clientY - rect.top}px`);
    });
  }, []);
}

/* ------------------------------------------------------------------ *
 * Pieces
 * ------------------------------------------------------------------ */

/**
 * Hexagonal tech badge.
 *
 * `clip-path` cuts through the border box, so a plain `border` would be
 * sliced off at the angled edges. The outline is instead built from two
 * stacked clipped layers: a tinted plate and a dark inset 1.5px smaller.
 */
function HexBadge({ badge }: { badge: HexBadge }) {
  return (
    <span className={cn("mhk-hex relative grid h-[50px] w-[44px] shrink-0 place-items-center", badge.tint.edge)}>
      <span className="mhk-hex absolute inset-[1.5px] bg-[#070E1A]" aria-hidden="true" />
      <span aria-hidden="true" className={cn("relative z-10 grid place-items-center", badge.tint.ink)}>
        {badge.glyph}
      </span>
      <span className="sr-only">{badge.label}</span>
    </span>
  );
}

function DomainCardView({ card, filter, onPointerMove }: {
  card: DomainCard;
  filter: FilterId;
  onPointerMove: (event: MouseEvent<HTMLElement>) => void;
}) {
  const dimmed = filter !== "all" && filter !== card.id;
  const lifted = filter === card.id;

  return (
    <article
      data-skills-rise-card
      data-domain={card.id}
      data-state={dimmed ? "dimmed" : lifted ? "lifted" : "idle"}
      onMouseMove={onPointerMove}
      className={cn(
        "group relative rounded-2xl border px-5 pb-5 pt-9 backdrop-blur-xl sm:px-6",
        "bg-[linear-gradient(145deg,rgba(13,28,46,0.72),rgba(6,13,24,0.88))]",
        // Properties are enumerated rather than using `transition-all`, which
        // would re-run the backdrop blur on every frame of every hover.
        "transition-[opacity,transform,border-color,box-shadow] duration-300 ease-out",
        "hover:-translate-y-1",
        dimmed && "scale-[0.98] border-cyan-300/15 opacity-[0.35]",
        lifted &&
          "scale-[1.02] border-cyan-400/55 opacity-100 shadow-[inset_0_1px_0_0_rgba(165,243,252,0.28),0_0_32px_rgba(34,211,238,0.2),0_20px_50px_-12px_rgba(0,0,0,0.75)]",
        !dimmed && !lifted &&
          "border-cyan-300/20 opacity-100 shadow-[inset_0_1px_0_0_rgba(165,243,252,0.2),0_20px_50px_-12px_rgba(0,0,0,0.75)] hover:border-cyan-400/45",
      )}
    >
      {/* cursor-tracked sheen */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background:
            "radial-gradient(240px circle at var(--mx, 50%) var(--my, 0px), rgba(34,211,238,0.13), transparent 72%)",
        }}
      />

      {/* overlapping hexagonal tech badges */}
      <div className="absolute -top-6 left-6 flex items-center gap-3">
        {card.badges.map((badge) => (
          <HexBadge key={`${card.id}-${badge.label}`} badge={badge} />
        ))}
      </div>

      <div className="relative flex items-start gap-3 sm:gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold tracking-wide text-white sm:text-lg">{card.title}</h3>

          <ul className="mt-3 flex flex-wrap gap-1.5">
            {card.pills.map((pill) => (
              <li
                key={pill}
                className="rounded-md border border-white/10 bg-slate-900/85 px-2.5 py-1 text-[11px] text-slate-200 sm:text-xs"
              >
                {pill}
              </li>
            ))}
          </ul>

          <p className="mt-4 inline-block rounded border border-cyan-400/15 bg-slate-950/70 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-300/75">
            {card.microTag}
          </p>
        </div>

        <div className="w-[34%] min-w-[74px] max-w-[124px] shrink-0 pt-1">{card.diagram}</div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ *
 * Section
 * ------------------------------------------------------------------ */

export function SkillsPreview() {
  const [filter, setFilter] = useState<FilterId>("all");
  const sectionRef = useRef<HTMLElement>(null);
  const handlePointerMove = useCursorSheen();

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    // Checked before anything is hidden, so a reduced-motion visitor keeps the
    // fully painted section rather than a blank one.
    if (prefersReducedMotion()) return;

    const gsap = motionEngine();

    const ctx = gsap.context(() => {
      const editorial = gsap.utils.toArray<HTMLElement>("[data-skills-rise]");
      const cards = gsap.utils.toArray<HTMLElement>("[data-skills-rise-card]");
      if (!editorial.length && !cards.length) return;

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: "top 80%",
          once: true,
          invalidateOnRefresh: true,
          refreshPriority: REFRESH_PRIORITY,
        },
      });

      if (editorial.length) {
        tl.fromTo(
          editorial,
          { y: 26, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.75,
            stagger: 0.08,
            ease: "power3.out",
            force3D: true,
            // Both properties are cleared so the filter classes below can own
            // opacity and transform once the reveal is done. A leftover inline
            // `opacity: 1` would outrank the dimmed state's class.
            clearProps: "transform,opacity",
          },
          0,
        );
      }

      if (cards.length) {
        tl.fromTo(
          cards,
          { y: 32, opacity: 0, scale: 0.96 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.8,
            stagger: 0.12,
            ease: "power3.out",
            force3D: true,
            clearProps: "transform,opacity",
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

  return (
    <section
      ref={sectionRef}
      id="skills"
      aria-labelledby="skills-heading"
      className="relative w-full overflow-hidden border-b border-white/10 bg-[#060B14] px-6 py-24 sm:px-12 lg:px-16 lg:py-32"
    >
      {/*
        Section-local styles. Kept inline so this section stays self-contained
        and the shared stylesheet is untouched.
      */}
      <style>{`
        .mhk-hex { clip-path: polygon(50% 0%, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%); }
        @keyframes mhkOrbitSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .mhk-orbit-spin { animation: mhkOrbitSpin 38s linear infinite; }
        @media (prefers-reduced-motion: reduce) {
          .mhk-orbit-spin { animation: none; }
        }
      `}</style>

      {/* architectural grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(34,211,238,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(34,211,238,0.035)_1px,transparent_1px)] bg-[size:64px_64px]"
      />
      {/* volumetric glow behind the diorama */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: "radial-gradient(circle at 68% 50%, rgba(34,211,238,0.14), transparent 58%)",
        }}
      />

      <div className="relative mx-auto grid w-full max-w-[1380px] grid-cols-1 gap-14 lg:grid-cols-12 lg:gap-x-12">
        {/* -------------------------------------------------- *
         * Left column — editorial intro
         * -------------------------------------------------- */}
        <div className="flex min-w-0 flex-col justify-center lg:col-span-5">
          <p
            data-skills-rise
            className="inline-flex w-fit items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-950/50 px-3.5 py-1.5 font-mono text-xs uppercase tracking-[0.22em] text-cyan-300"
          >
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            03 / SKILLS &amp; TECH STACK
          </p>

          {/*
            Sizes live on the spans, never on the <h2>. globals.css sets a
            font-size on bare h2 outside any @layer, and an unlayered rule
            beats @layer utilities — a `text-*` class on the element itself
            would be silently dropped.
          */}
          <h2
            id="skills-heading"
            data-skills-rise
            className="mt-5 font-bold uppercase leading-[0.98] tracking-[-0.01em] text-balance"
          >
            <span className="block text-[1.8rem] text-white sm:text-[2.3rem] lg:text-[1.95rem] xl:text-[2.55rem] 2xl:text-[3rem]">
              THE STACK BEHIND
            </span>
            <span className="block text-[1.8rem] text-cyan-400 drop-shadow-[0_0_24px_rgba(34,211,238,0.28)] sm:text-[2.3rem] lg:text-[1.95rem] xl:text-[2.55rem] 2xl:text-[3rem]">
              INTERACTIVE WORK.
            </span>
          </h2>

          <p data-skills-rise className="mt-6 max-w-[46ch] text-sm leading-[1.75] text-slate-400 sm:text-[15px]">
            I bring together interactive frontend interfaces, smooth 3D motion, and dependable backend logic to turn
            ideas into clear, reliable digital products.
          </p>

          <ul data-skills-rise className="mt-8 flex flex-wrap gap-2.5">
            {FOCUS_PILLS.map((pill) => (
              <li
                key={pill}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-900/70 px-3.5 py-1.5 text-[13px] text-slate-300 backdrop-blur-sm"
              >
                <span aria-hidden="true" className="h-1 w-1 rounded-full bg-cyan-400/70" />
                {pill}
              </li>
            ))}
          </ul>
        </div>

        {/* -------------------------------------------------- *
         * Right column — orbital diorama
         * -------------------------------------------------- */}
        <div className="relative min-w-0 lg:col-span-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 z-0 hidden -translate-x-1/2 -translate-y-1/2 lg:block"
          >
            <OrbitalCore />
          </div>

          <div className="relative z-10 flex flex-col gap-10 pt-7 lg:gap-8">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-6">
              <div className="min-w-0 lg:mt-4">
                <DomainCardView card={CARDS[0]} filter={filter} onPointerMove={handlePointerMove} />
              </div>
              <div className="min-w-0 lg:-mt-4">
                <DomainCardView card={CARDS[1]} filter={filter} onPointerMove={handlePointerMove} />
              </div>
            </div>

            <div className="min-w-0 lg:mx-auto lg:mt-4 lg:w-full lg:max-w-[540px]">
              <DomainCardView card={CARDS[2]} filter={filter} onPointerMove={handlePointerMove} />
            </div>

            <div
              data-skills-rise-card
              role="group"
              aria-label="Filter skills by category"
              className="flex flex-wrap items-center justify-start gap-2 lg:justify-end"
            >
              {FILTERS.map((item) => {
                const isActive = filter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    aria-pressed={isActive}
                    className={cn(
                      "rounded-full border px-3 py-1.5 font-mono text-xs tracking-wider sm:text-[13px]",
                      "transition-[color,background-color,border-color,box-shadow] duration-200 ease-out",
                      isActive
                        ? "border-cyan-400/45 bg-cyan-400/12 text-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.2)]"
                        : "border-white/10 text-slate-400 hover:text-slate-200",
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
