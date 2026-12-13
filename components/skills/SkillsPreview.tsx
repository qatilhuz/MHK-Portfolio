"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { cn } from "@/lib/utils";
import { motionEngine, prefersReducedMotion } from "@/lib/motion/engine";
import {
  AtomGlyph,
  BackendDiagram,
  BranchGlyph,
  CloudGlyph,
  ContainerGlyph,
  CylinderGlyph,
  DatabaseDiagram,
  FrontendDiagram,
  GearsGlyph,
  OrbitalCore,
  QualityDiagram,
  ShieldCheckGlyph,
  SparkGlyph,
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

type DomainId = "frontend" | "backend" | "database" | "qa";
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
      { label: "REST API", tint: TINT.cyan, glyph: <TextGlyph tight>API</TextGlyph> },
      { label: "Gemini AI", tint: TINT.indigo, glyph: <SparkGlyph /> },
    ],
    pills: ["Node.js", "Flutter", "REST APIs", "LLM / Gemini API", "Java Backend"],
    microTag: "SYSTEMS & AI LOGIC",
    diagram: <BackendDiagram />,
  },
  {
    id: "database",
    title: "DATABASE & DEPLOYMENT",
    badges: [
      { label: "Database", tint: TINT.cyan, glyph: <CylinderGlyph /> },
      { label: "Docker", tint: TINT.indigo, glyph: <ContainerGlyph /> },
      { label: "Cloud", tint: TINT.emerald, glyph: <CloudGlyph /> },
    ],
    pills: ["MongoDB", "MySQL", "PostgreSQL", "Docker", "Netlify", "Git / GitHub"],
    microTag: "DATA & INFRASTRUCTURE",
    diagram: <DatabaseDiagram />,
  },
  {
    id: "qa",
    title: "QUALITY & WORKFLOW",
    badges: [
      { label: "Git Branch", tint: TINT.indigo, glyph: <BranchGlyph /> },
      { label: "QA Verified", tint: TINT.emerald, glyph: <ShieldCheckGlyph /> },
      { label: "Automation", tint: TINT.cyan, glyph: <GearsGlyph /> },
    ],
    pills: ["Software Testing & QA", "User Flow Verification", "End-to-End Flows", "Debugging & Reliability"],
    microTag: "QUALITY & VERIFICATION",
    diagram: <QualityDiagram />,
  },
];

const FOCUS_PILLS = ["3D & Motion Interfaces", "Full-Stack & Mobile", "Tested & Reliable Flows"];

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "[ All ]" },
  { id: "frontend", label: "[ Frontend & 3D ]" },
  { id: "backend", label: "[ Backend & AI ]" },
  { id: "database", label: "[ Database & Cloud ]" },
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
        "group relative h-full rounded-2xl border px-5 pb-5 pt-9 backdrop-blur-2xl sm:px-6",
        // Liquid glass: a bright refractive edge at the top-left falling away
        // into deep translucent navy, so the lit core behind shows through.
        "bg-[linear-gradient(135deg,rgba(255,255,255,0.075)_0%,rgba(14,32,52,0.42)_38%,rgba(5,11,20,0.68)_100%)]",
        // Glossy specular sheen across the top-left corner.
        "before:pointer-events-none before:absolute before:inset-0 before:rounded-2xl before:content-['']",
        "before:bg-[linear-gradient(125deg,rgba(255,255,255,0.12)_0%,transparent_42%)]",
        // Properties are enumerated rather than using `transition-all`, which
        // would re-run the backdrop blur on every frame of every hover.
        "transition-[opacity,transform,border-color,box-shadow] duration-300 ease-out",
        "hover:-translate-y-1",
        dimmed && "scale-[0.98] border-white/10 opacity-[0.35]",
        lifted &&
          "scale-[1.02] border-cyan-400/55 opacity-100 shadow-[inset_0_1px_1px_0_rgba(255,255,255,0.34),inset_0_0_24px_rgba(34,211,238,0.14),0_0_34px_rgba(34,211,238,0.2),0_24px_48px_-12px_rgba(0,0,0,0.85)]",
        !dimmed && !lifted &&
          "border-white/15 opacity-100 shadow-[inset_0_1px_1px_0_rgba(255,255,255,0.28),inset_0_0_24px_rgba(34,211,238,0.06),0_24px_48px_-12px_rgba(0,0,0,0.85)] hover:border-cyan-300/45",
      )}
    >
      {/* cursor-tracked edge illumination */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background:
            "radial-gradient(240px circle at var(--mx, 50%) var(--my, 0px), rgba(34,211,238,0.15), transparent 72%)",
        }}
      />

      {/* overlapping hexagonal tech badges */}
      <div className="absolute -top-6 left-6 z-10 flex items-center gap-3">
        {card.badges.map((badge) => (
          <HexBadge key={`${card.id}-${badge.label}`} badge={badge} />
        ))}
      </div>

      <div className="relative z-10 flex items-start gap-3 sm:gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold tracking-wide text-white sm:text-lg">{card.title}</h3>

          <ul className="mt-3 flex flex-wrap gap-1.5">
            {card.pills.map((pill) => (
              <li
                key={pill}
                className="rounded-md border border-white/10 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-200 sm:text-xs"
              >
                {pill}
              </li>
            ))}
          </ul>

          <p className="mt-4 inline-block rounded border border-cyan-400/15 bg-slate-950/60 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-300/75">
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
      className="relative w-full overflow-hidden border-b border-white/10 bg-background px-6 py-24 sm:px-12 lg:px-16 lg:py-32"
    >
      {/*
        Section-local styles. Kept inline so this section stays self-contained
        and the shared stylesheet is untouched.

        Every loop here is a CSS keyframe on `transform`, `opacity` or
        `stroke-dashoffset` — no JS ticks. Animated paths declare
        `pathLength="100"`, so one shared `mhkTravel` keyframe moves a dash
        exactly one full pass along any path regardless of its real length.
      */}
      <style>{`
        .mhk-hex { clip-path: polygon(50% 0%, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%); }

        @keyframes mhkSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes mhkSpinRev { from { transform: rotate(0deg); } to { transform: rotate(-360deg); } }
        .mhk-ring-a { animation: mhkSpin 28s linear infinite; }
        .mhk-ring-b { animation: mhkSpinRev 42s linear infinite; }
        .mhk-ring-c { animation: mhkSpin 34s linear infinite; }

        @keyframes mhkTravel { from { stroke-dashoffset: 100; } to { stroke-dashoffset: 0; } }
        .mhk-trace { stroke-dasharray: 9 91; animation: mhkTravel 3.6s linear infinite; }
        .mhk-packet { stroke-dasharray: 8 92; animation: mhkTravel 2.4s linear infinite; }
        .mhk-pipe { stroke-dasharray: 13 87; animation: mhkTravel 3.2s linear infinite; }

        @keyframes mhkNodeGlow { 0%, 100% { opacity: 0.3; } 50% { opacity: 0.95; } }
        .mhk-node-glow { animation: mhkNodeGlow 2.8s ease-in-out infinite; }

        @keyframes mhkLevitate { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        .mhk-levitate { transform-box: fill-box; transform-origin: center; animation: mhkLevitate 4s ease-in-out infinite; }

        @keyframes mhkFloat { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
        .mhk-float { transform-box: fill-box; transform-origin: center; animation: mhkFloat 3.4s ease-in-out infinite; }

        @keyframes mhkPing { 0% { transform: scale(0.78); opacity: 0.6; } 72%, 100% { transform: scale(1.3); opacity: 0; } }
        .mhk-ping { transform-box: fill-box; transform-origin: center; animation: mhkPing 2.6s ease-out infinite; }

        @keyframes mhkStore { 0%, 100% { opacity: 0.2; } 45% { opacity: 0.92; } }
        .mhk-store { animation: mhkStore 2.1s ease-in-out infinite; }

        @keyframes mhkStep { 0%, 100% { opacity: 0.32; } 10%, 22% { opacity: 1; } }
        .mhk-step { animation: mhkStep 3.2s linear infinite; }

        @keyframes mhkVerify { 0%, 62% { opacity: 0.2; } 74%, 92% { opacity: 0.95; } 100% { opacity: 0.2; } }
        .mhk-verify { animation: mhkVerify 3.2s linear infinite; }

        @media (prefers-reduced-motion: reduce) {
          .mhk-ring-a, .mhk-ring-b, .mhk-ring-c, .mhk-node-glow, .mhk-levitate,
          .mhk-float, .mhk-ping, .mhk-store, .mhk-step, .mhk-verify { animation: none; }
          .mhk-trace, .mhk-packet, .mhk-pipe { animation: none; stroke-dasharray: none; opacity: 0; }
        }
      `}</style>

      {/*
        Atmosphere only — no grid lines, no blue wash. The canvas is the
        site's own --background token, the same value AboutMe (transparent
        over the body) and ExperiencePreview (bg-background) resolve to, so
        the three sections read as one continuous surface.
      */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: "radial-gradient(circle at 66% 50%, rgba(34,211,238,0.09), transparent 55%)",
        }}
      />

      <div className="relative mx-auto grid w-full max-w-[1380px] grid-cols-1 gap-14 xl:grid-cols-12 xl:gap-x-12">
        {/* -------------------------------------------------- *
         * Left column — editorial intro
         * -------------------------------------------------- */}
        <div className="flex min-w-0 flex-col justify-center xl:col-span-5">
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
            would be silently dropped. The step down at xl is deliberate:
            that is where the column narrows to 5 of 12 tracks.
          */}
          <h2
            id="skills-heading"
            data-skills-rise
            className="mt-5 font-bold uppercase leading-[0.98] tracking-[-0.01em] text-balance"
          >
            <span className="block text-[1.8rem] text-white sm:text-[2.3rem] md:text-[2.6rem] lg:text-[3rem] xl:text-[2.6rem] 2xl:text-[3.1rem]">
              THE STACK BEHIND
            </span>
            <span className="block text-[1.8rem] text-cyan-400 drop-shadow-[0_0_24px_rgba(34,211,238,0.28)] sm:text-[2.3rem] md:text-[2.6rem] lg:text-[3rem] xl:text-[2.6rem] 2xl:text-[3.1rem]">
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
         * Right column — 4-card orbital diorama
         * -------------------------------------------------- */}
        <div className="relative min-w-0 xl:col-span-7">
          <div className="pt-10">
            {/* The core and the card grid share this box, so the core lands
                on the exact centre intersection of the 2x2. */}
            <div className="relative">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 z-0 hidden -translate-x-1/2 -translate-y-1/2 md:block"
              >
                <OrbitalCore />
              </div>

              <div className="relative z-10 grid grid-cols-1 gap-x-6 gap-y-11 md:grid-cols-2">
                <div className="min-w-0">
                  <DomainCardView card={CARDS[0]} filter={filter} onPointerMove={handlePointerMove} />
                </div>
                {/* right column rides slightly higher so the four cards orbit
                    the core rather than sitting on a rigid baseline */}
                <div className="min-w-0 md:-translate-y-4">
                  <DomainCardView card={CARDS[1]} filter={filter} onPointerMove={handlePointerMove} />
                </div>
                <div className="min-w-0">
                  <DomainCardView card={CARDS[2]} filter={filter} onPointerMove={handlePointerMove} />
                </div>
                <div className="min-w-0 md:-translate-y-4">
                  <DomainCardView card={CARDS[3]} filter={filter} onPointerMove={handlePointerMove} />
                </div>
              </div>
            </div>

            <div
              data-skills-rise-card
              role="group"
              aria-label="Filter skills by category"
              className="mt-10 flex flex-wrap items-center justify-start gap-2 md:justify-end"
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
