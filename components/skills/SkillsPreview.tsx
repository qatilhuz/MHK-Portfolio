"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Cpu, Radio } from "lucide-react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  coreStrengths,
  getActiveSkillCategories,
  getSkillsByCategory,
} from "@/data/skills";
import { cn } from "@/lib/utils";
import { motionEngine, prefersReducedMotion } from "@/lib/motion/engine";
import type { SkillCategory } from "@/types";

/**
 * Refresh priority for Section 06.
 *
 * CapabilitiesSection (03) runs at 2 and the Selected Work reel (04) at 1,
 * because both insert or consume pinned height that everything below them is
 * measured against. This section adds no pin and no spacer, so it refreshes
 * last at 0 and can never move an upstream calculation.
 */
const REFRESH_PRIORITY = 0;

/**
 * Shared card surface.
 *
 * The same frosted slate-cyan glass the About Me HUD and the Capabilities
 * deck use, so the three sections read as one material rather than three
 * separate treatments. `transition-all` is deliberately avoided: it would
 * animate backdrop-filter on every hover, which forces the compositor to
 * re-read everything beneath the card each frame.
 */
const GLASS =
  "rounded-2xl border border-cyan-300/20 bg-[linear-gradient(145deg,rgba(14,30,46,0.65),rgba(6,14,24,0.82))] backdrop-blur-xl transition-[border-color,background-color,box-shadow] duration-300";

export function SkillsPreview() {
  const categories = getActiveSkillCategories();
  const [active, setActive] = useState<SkillCategory>(categories[0]);
  const items = useMemo(() => getSkillsByCategory(active), [active]);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    // Checked before anything is hidden, so a reduced-motion visitor keeps
    // the fully painted section.
    if (prefersReducedMotion()) return;

    const gsap = motionEngine();

    const ctx = gsap.context(() => {
      const blocks = gsap.utils.toArray<HTMLElement>("[data-skills-reveal]");
      if (!blocks.length) return;

      gsap.fromTo(
        blocks,
        { y: 24, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.7,
          stagger: 0.08,
          ease: "power3.out",
          force3D: true,
          // Transforms are dropped once the reveal finishes so nothing in
          // this section is still carrying a matrix while the page scrolls.
          clearProps: "transform",
          scrollTrigger: {
            trigger: section,
            start: "top 80%",
            once: true,
            invalidateOnRefresh: true,
            refreshPriority: REFRESH_PRIORITY,
          },
        },
      );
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
      className="relative min-h-[92svh] w-full overflow-hidden border-b border-white/10 bg-transparent px-6 py-24 sm:px-12 lg:px-16 lg:py-32"
    >
      {/* Architectural grid, matched to About Me so the two read continuously. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(34,211,238,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(34,211,238,0.04)_1px,transparent_1px)] bg-[size:64px_64px]"
      />
      {/* Ambient wash, mirrored to the right so it sits opposite the About Me glow. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_72%_50%,rgba(34,211,238,0.12),transparent_55%)]"
      />

      <div className="relative mx-auto w-full max-w-[1380px]">
        {/* ============ HEADER ============ */}
        <div data-skills-reveal>
          <span className="inline-flex items-center gap-2.5 rounded-full border border-cyan-400/25 bg-cyan-950/50 px-4 py-1.5 font-mono text-xs uppercase tracking-[0.22em] text-cyan-300">
            <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            My Toolkit
          </span>
        </div>

        {/*
          The heading carries no `text-*` utility on purpose. `app/globals.css`
          sets a font-size on bare `h2` OUTSIDE any @layer, and unlayered rules
          beat Tailwind's layered utilities, so a size class on the element
          itself is silently dropped. The spans are the size carriers.
        */}
        <h2 data-skills-reveal className="mt-5 text-balance">
          <span className="block text-[2.25rem] font-black uppercase leading-[1.03] tracking-tight text-white sm:text-[3rem] xl:text-[3.55rem]">
            Skills &amp;
          </span>
          <span className="block text-[2.25rem] font-black uppercase leading-[1.03] tracking-tight text-cyan-400 drop-shadow-[0_0_24px_rgba(34,211,238,0.28)] sm:text-[3rem] xl:text-[3.55rem]">
            Technologies.
          </span>
        </h2>

        <p
          data-skills-reveal
          className="mt-6 max-w-2xl text-base font-medium leading-relaxed text-slate-100 sm:text-lg"
        >
          A collection of technologies I use to build, test, and improve modern web
          applications.
        </p>

        {/* ============ BODY ============ */}
        <div className="mt-12 grid gap-8 lg:grid-cols-[minmax(0,0.72fr)_minmax(14rem,0.28fr)] lg:items-stretch">
          <div
            data-skills-reveal
            className={cn(GLASS, "min-w-0 p-6 hover:border-cyan-400/45 md:p-8")}
          >
            <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-cyan-300/25 bg-cyan-400/10 text-cyan-300">
                  <Cpu size={18} aria-hidden="true" />
                </span>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-cyan-300/80">
                    Capability matrix
                  </p>
                  <p className="mt-1 text-sm text-slate-300/85">
                    Explore the technologies behind my work.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-emerald-300">
                <Radio size={11} aria-hidden="true" />
                Actively used
              </span>
            </div>

            <div
              role="tablist"
              aria-label="Skill categories"
              className="flex flex-wrap gap-2 border-b border-cyan-300/15 pb-6"
            >
              {categories.map((category) => {
                const selected = category === active;
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className={cn(
                      "rounded-full border px-3.5 py-2 text-sm transition-[border-color,background-color,color,box-shadow] duration-[var(--motion-micro)]",
                      selected
                        ? "border-cyan-400/45 bg-cyan-400/15 text-cyan-50 shadow-[0_0_24px_-8px_rgba(34,211,238,0.85)]"
                        : "border-white/10 bg-slate-900/60 text-slate-300/70 hover:border-cyan-400/40 hover:bg-slate-900/80 hover:text-white",
                    )}
                    onClick={() => setActive(category)}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Core strengths">
              {coreStrengths.map((item) => (
                <li
                  key={item}
                  className="inline-flex items-center rounded-lg border border-cyan-300/20 bg-slate-900/70 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-cyan-200/90"
                >
                  {item}
                </li>
              ))}
            </ul>

            <ul
              role="tabpanel"
              className="mt-8 grid gap-2 sm:grid-cols-2 xl:grid-cols-3"
              aria-label={`${active} skills`}
            >
              {items.map((skill, index) => (
                <li
                  key={skill.id}
                  className="flex items-center gap-3 rounded-xl border border-white/10 bg-slate-900/65 px-3.5 py-3 text-sm text-slate-200 backdrop-blur-md transition-colors duration-300 hover:border-cyan-400/45 hover:text-white"
                >
                  <span className="font-mono text-[10px] text-cyan-300/70">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span>{skill.name}</span>
                </li>
              ))}
            </ul>
          </div>

          <aside
            data-skills-reveal
            className={cn(
              GLASS,
              "relative flex min-h-[24rem] items-center justify-center overflow-hidden hover:border-cyan-400/45",
            )}
            aria-label="Data core destination"
          >
            <div
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(34,211,238,0.14),transparent_48%)]"
              aria-hidden="true"
            />
            <div className="relative grid h-52 w-52 place-items-center rounded-full border border-cyan-300/20">
              <div className="absolute inset-5 rounded-full border border-dashed border-cyan-300/25" />
              <div className="absolute inset-12 rounded-full border border-cyan-200/20 shadow-[0_0_45px_rgba(34,211,238,0.14)]" />
              <div className="text-center">
                <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-cyan-300">
                  Toolkit
                </p>
                <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.18em] text-slate-400">
                  Build · Test · Ship
                </p>
              </div>
            </div>
            <div className="absolute inset-x-6 bottom-6 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.18em] text-slate-400">
              <span>Practical stack</span>
              <span>Skills</span>
            </div>
          </aside>
        </div>

        <p data-skills-reveal className="mt-10 text-base text-slate-300/85">
          Always learning. Always improving. Always building.
        </p>
      </div>
    </section>
  );
}
