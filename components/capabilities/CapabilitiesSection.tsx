"use client";

import { useEffect, useRef } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motionEngine, prefersReducedMotion } from "@/lib/motion/engine";

/**
 * Section 03 - Capabilities.
 *
 * On desktop the whole viewport locks in place when this section reaches the
 * top of the screen. The left column never moves. The right column is a
 * full-height dock: cards 01 -> 05 rise from below the fold one after another
 * and come to rest in a single vertical column, each sitting 3px under the
 * one before it. Nothing overlaps - every card's resting place is simply its
 * natural position in the flex column, and the only thing GSAP animates is
 * how far below that position the card is currently sitting. When the deck is
 * complete the pin releases and the page continues into Section 04.
 *
 * WHY THIS SECTION USED TO VANISH THE INSTANT IT PINNED, AND WHY IT NO LONGER
 * DOES. This is the whole reason for `pinType: "transform"` below, so it is
 * worth writing down properly.
 *
 * GSAP's default pin (`pinType: "fixed"`) switches the element to
 * `position: fixed` and gives it a `top` measured against the viewport. That
 * only works if the viewport is actually the element's containing block. The
 * real ancestor chain here is:
 *
 *   html / body  (overflow-x: clip)
 *     div[data-arcade-spatial-root].relative.isolate   <- SiteChrome
 *       div.relative.z-[1].flex
 *         main#main-content.flex-1
 *           div.relative.isolate.overflow-hidden       <- cyber rain wrapper
 *             div.relative.z-10
 *               section#capabilities
 *
 * and app/globals.css carries, unconditionally and on every page:
 *
 *   [data-arcade-spatial-root] {
 *     transform-origin: 50% 50%;
 *     backface-visibility: hidden;
 *     transform-style: preserve-3d;    <- the culprit
 *   }
 *
 * `transform-style: preserve-3d` establishes a 3D rendering context, and in
 * Blink/WebKit that makes the element a containing block for fixed-position
 * descendants - exactly like `transform`, `perspective` or `contain: paint`.
 * So the moment the pin engaged, the section's `top: 0` stopped meaning "the
 * top of the viewport" and started meaning "the top of the spatial root",
 * which is the top of the document. The section was duly teleported a couple
 * of viewports above the scroll position and disappeared. `position: sticky`,
 * used by an earlier build of this section, is immune to that - which is why
 * the bug only appeared when the pin was introduced.
 *
 * The fix is `pinType: "transform"`: GSAP leaves the element in normal flow
 * and translates it to hold it still instead of taking it out of flow. No
 * containing block can interfere, so this is immune to that CSS rule and to
 * any future transform/filter/contain added anywhere up the chain. It is the
 * same mechanism GSAP uses by default on touch devices. The alternative -
 * deleting `preserve-3d` from globals.css - would reach outside this section
 * into the arcade's zoom transition for no extra benefit.
 *
 * Lenis drives the real window scroll and SmoothScroll already wires
 * `lenis.on("scroll", ScrollTrigger.update)`, so the pin tracks the smoothed
 * position instead of fighting it.
 *
 * RAIN COVERAGE. `pinSpacing: true` leaves a spacer the height of the pinned
 * runway inside the rain wrapper, so the wrapper grows by the full runway and
 * the rain canvas - `absolute inset-0` of that wrapper - stretches over the
 * entire runway on its own, then stops exactly where Section 04 begins. With
 * transform pinning the section also stays inside that spacer at all times,
 * so the wrapper's `overflow-hidden` has nothing to clip.
 */

type Capability = {
  number: string;
  /** Verbatim, including the wide spacing around the slashes. */
  label: string;
  title: string;
  body: string;
};

const CAPABILITIES: readonly Capability[] = [
  {
    number: "01",
    label: "PRODUCTS  /  WEB APPLICATIONS",
    title: "Digital products & web applications",
    body: "Turn an idea into a useful digital experience. Build responsive web applications that make important tasks clear, accessible, and easy to complete.",
  },
  {
    number: "02",
    label: "PLATFORMS  /  DASHBOARDS",
    title: "Business platforms & dashboards",
    body: "Bring information, everyday actions, and operational workflows into a clearer space. Make complex processes easier to understand and manage.",
  },
  {
    number: "03",
    label: "BACKEND  /  APIS  /  DATA",
    title: "Backend systems & API integration",
    body: "Connect the experience to the logic behind it. Build and integrate application functionality, APIs, and data flows that help software work as one system.",
  },
  {
    number: "04",
    label: "WORKFLOWS  /  INTEGRATIONS",
    title: "Workflow automation & integrations",
    body: "Reduce avoidable repetition by connecting tools and simplifying routine steps. Focus on practical improvements that make work flow more smoothly.",
  },
  {
    number: "05",
    label: "TESTING  /  QUALITY  /  RELIABILITY",
    title: "Software quality & testing",
    body: "Look beyond whether a feature works once. Check user flows, investigate unexpected behaviour, and improve the reliability of the overall experience.",
  },
];

/**
 * The frosted dark-cyan glass, unchanged in character.
 *
 * The geometry is what changed: the cards no longer sit on top of one another
 * so they no longer need to be read through each other, but the >=0.90 alpha
 * is kept because the shared cyber rain is still moving behind the whole
 * column and a thinner glass lets it strobe through the body copy.
 *
 * At `lg` the padding tightens to `px-5 py-2.5` and the card becomes a row -
 * index in a gutter, text beside it - because five cards and their 3px gaps
 * have to live inside one viewport height at the same time.
 *
 * The type step up to 18px/14.5px waits for `2xl`, not `xl`. At 1280 the
 * column is only about 110px wider than at 1024, so bumping the body there
 * pushes card 03 onto a third line and costs more height than the extra
 * width buys - measured, that combination overflowed a 768px laptop by 9px.
 * Holding the larger sizes until 1536 keeps every card at two lines from
 * 1280 up. Worst case is now card 01 at 1024px wide, where its body does
 * wrap to three lines: 126px against a 135px budget at 768px tall.
 */
const CARD_SURFACE = [
  "relative flex items-start gap-4 rounded-2xl p-6 sm:p-7",
  "lg:h-full lg:items-center lg:gap-4 lg:rounded-xl lg:px-5 lg:py-2.5 2xl:gap-5 2xl:px-6 2xl:py-3",
  "bg-[linear-gradient(145deg,rgba(8,20,34,0.90),rgba(4,11,20,0.94))] backdrop-blur-2xl",
  "border border-cyan-300/30",
  "shadow-[inset_0_1px_0_0_rgba(165,243,252,0.28),0_20px_50px_-12px_rgba(0,0,0,0.8),0_0_28px_-6px_rgba(34,211,238,0.18)]",
].join(" ");

/**
 * How far below its docked position a card waits, on top of a full viewport
 * height. Every card starts one screen plus this margin below where it lands,
 * so none of them is ever visible before its turn - the section is
 * `overflow-hidden`, so they are simply clipped until they rise into it.
 */
const CARD_ENTRY_OFFSET = 80;

/**
 * The cascade, expressed as the brief states it: each card starts once the
 * previous one is a given fraction of the way through its own rise.
 *
 *   02 at 70% of 01   ->  0.00 + 0.70 = 0.70
 *   03 at 60% of 02   ->  0.70 + 0.60 = 1.30
 *   04 at 50% of 03   ->  1.30 + 0.50 = 1.80
 *   05 at 40% of 04   ->  1.80 + 0.40 = 2.20
 *
 * Every rise is one timeline unit long, so these fractions are fractions of
 * elapsed time. Under `power2.out` a card has already covered 1-(1-t)^2 of
 * its distance at time t, so when 02 launches at 70% of 01's time, 01 is
 * actually 91% of the way home and visually all but docked. The series
 * accelerates: the gap between launches shrinks 0.70 -> 0.60 -> 0.50 -> 0.40,
 * so the column fills faster the fuller it gets.
 */
const CASCADE_STARTS = [0, 0.7, 1.3, 1.8, 2.2] as const;

/** Stillness on the completed column before the pin releases. */
const SETTLE = 0.25;

export function CapabilitiesSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const gsap = motionEngine();

    // Bail before anything is moved or hidden. Every class that builds the
    // pinned layout is behind `motion-safe:`, so the markup collapses to the
    // same readable column mobile gets - no stranded offscreen cards, no
    // empty runway.
    if (prefersReducedMotion()) return;

    let mm: ReturnType<typeof gsap.matchMedia> | undefined;

    const ctx = gsap.context(() => {
      mm = gsap.matchMedia();

      mm.add("(min-width: 1024px)", () => {
        const cards = gsap.utils.toArray<HTMLElement>("[data-dock-card]");
        if (cards.length !== CAPABILITIES.length) return;

        /**
         * Each card's docked position is its natural position in the flex
         * column - `y: 0`. Nothing is absolutely positioned and nothing is
         * rotated, which is what makes the 3px gaps uniform and razor-sharp:
         * they are literally `gap-[3px]`, not a number GSAP has to maintain.
         *
         * The travel is written by GSAP alone. A single element must have a
         * single transform writer: in Tailwind v4 `translate-*` and `rotate-*`
         * emit the standalone `translate:`/`rotate:` properties, which stack
         * on top of GSAP's `transform` matrix rather than yielding to it.
         *
         * NOTHING DIMS. `y` is the only property that changes between the
         * start and the end of a rise. Every card is pinned to `opacity: 1`
         * and `scale: 1` at the set and again in every tween's end state, so
         * a card that docked thirty frames ago looks exactly as bright and as
         * large as the one still on its way up. An earlier build pushed
         * settled cards back to 0.65 and then 0.35 opacity with a scale-down
         * and a negative y nudge, which is what made them read as disabled.
         * Those tweens are gone; the explicit 1s here are what keep them gone
         * if anyone reaches for a stagger later.
         */
        gsap.set(cards, { y: () => window.innerHeight + CARD_ENTRY_OFFSET, opacity: 1, scale: 1 });

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: section,
            // The section is exactly h-screen, so "+=225%" - which GSAP
            // resolves against the TRIGGER's height, not the viewport's - is
            // an unambiguous 225vh of runway. The timeline runs 3.45 units
            // (05 ends at 3.20, plus the settle), so one unit is ~65vh.
            start: "top top",
            end: "+=225%",
            pin: true,
            pinSpacing: true,
            // See the note at the top of this file. An ancestor
            // (`[data-arcade-spatial-root]`) sets `transform-style:
            // preserve-3d`, which makes it the containing block for
            // fixed-position descendants - so the default `pinType: "fixed"`
            // resolved this section's `top` against the document instead of
            // the viewport and threw it off-screen. Transform pinning keeps
            // the element in flow and is immune to that.
            pinType: "transform",
            scrub: 0.45,
            anticipatePin: 1,
            /**
             * Re-measure on every refresh. The start offset of every card is
             * `window.innerHeight + 80`, which is only correct for the
             * viewport that was on screen when the timeline was built - on a
             * resize or an orientation change it is stale, and the cards
             * would either start partly visible or overshoot their dock.
             *
             * This is also exactly why the rises below are `fromTo` and not
             * `to`. Invalidating a plain `to` makes it re-record its START
             * from wherever the element happens to be at that moment, which
             * mid-scroll is some arbitrary point on the runway. A `fromTo`
             * with a function-based `from` re-evaluates the function instead,
             * so it picks up the new viewport height and nothing else.
             */
            invalidateOnRefresh: true,
            /**
             * This section must be measured before anything below it.
             *
             * `pinSpacing` inserts the whole runway as a spacer here, so every
             * start/end further down the page depends on this trigger having
             * been refreshed first. ScrollTrigger will not sort its triggers
             * at all unless at least one declares a priority
             * (`"refreshPriority" in vars` sets the internal `_sort` flag),
             * and without a sort it refreshes in creation order - which is
             * inverted here, because the reel below builds its triggers in a
             * layout effect while this one builds in a passive effect.
             *
             * 2 against the reel's 1: higher refreshes first.
             */
            refreshPriority: 2,
          },
        });

        cards.forEach((card, i) => {
          tl.fromTo(
            card,
            { y: () => window.innerHeight + CARD_ENTRY_OFFSET },
            { y: 0, opacity: 1, scale: 1, duration: 1, ease: "power2.out" },
            CASCADE_STARTS[i],
          );
        });

        // Stillness on the finished column before the viewport unlocks into
        // Section 04.
        tl.to({}, { duration: SETTLE });

        return () => {
          gsap.set(cards, { clearProps: "all" });
        };
      });

      // Below lg nothing is pinned and nothing is docked - five
      // reading-length cards cannot share a phone viewport, and trapping the
      // scroll there would be worse. Plain vertical list, transforms cleared.
      mm.add("(max-width: 1023px)", () => {
        gsap.set("[data-dock-card]", { clearProps: "all" });
      });
    }, section);

    /**
     * Re-measure once the section is actually on the page. A pinned trigger
     * caches start/end from getBoundingClientRect() at creation time, and
     * everything above this section settles *after* that: the two lazy R3F
     * canvases in the rain wrapper mount with `ssr: false`, and the hero
     * fonts land later still. Measuring through a layout that is still
     * moving is how a pin ends up starting at the wrong scroll position.
     * One frame later is enough, and it is cancelled on unmount so a fast
     * route change cannot refresh against a torn-down tree.
     */
    const refreshFrame = requestAnimationFrame(() => ScrollTrigger.refresh());

    return () => {
      cancelAnimationFrame(refreshFrame);
      mm?.revert();
      ctx.revert();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="capabilities"
      aria-labelledby="capabilities-heading"
      /*
        `z-20` is explicit rather than auto. The rain canvas sits at z-0 of
        the wrapper and this section's own vignette sits at -z-10; pinning
        rewrites the element's transform and stacking, and an auto z-index
        here is the difference between "above the rain" and "behind it" the
        moment that happens. `w-full` keeps the width from collapsing when
        GSAP measures the element for the pin spacer.

        `overflow-hidden` is what hides the waiting cards: they sit a full
        viewport below their dock, inside a box that is exactly one viewport
        tall, so they are clipped until they rise into it. No opacity trick
        is needed and none is used.
      */
      className="relative isolate z-20 w-full motion-safe:lg:flex motion-safe:lg:h-screen motion-safe:lg:items-center motion-safe:lg:overflow-hidden"
    >
      {/*
        Atmospheric tint only, fully translucent, so the shared cyber rain
        still reads behind the glass. No wireframes, no circuitry, no
        illustration of any kind behind the cards.
      */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_58%_40%_at_50%_18%,rgba(2,6,23,0.5),transparent_72%)]"
      />

      <div className="mx-auto w-full max-w-[1380px] px-6 py-24 sm:px-12 lg:grid lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-16 motion-safe:lg:h-full motion-safe:lg:py-0">
        {/* ---- col-span-5 : locked in place, never moves ---- */}
        <div className="flex flex-col justify-center lg:col-span-5">
          <p className="font-mono text-xs uppercase tracking-[0.26em] text-cyan-400 sm:text-sm">
            WHAT CAN BE BUILT
          </p>

          {/*
            THE SIZE LIVES ON THE SPANS, NOT THE <h2>. app/globals.css sets
            `h2 { font-size: clamp(1.5rem, 2.4vw, 2rem) }` outside any cascade
            layer, and Tailwind emits utilities inside `@layer utilities` -
            unlayered beats layered regardless of specificity, so any
            `text-*` put on the <h2> itself is silently discarded. The spans
            are not <h2> elements, so nothing competes with them.
          */}
          <h2 id="capabilities-heading" className="mt-4 text-balance">
            <span className="text-[clamp(1.6875rem,2.7vw,2.25rem)] font-bold leading-[1.06] text-white">
              THE EXPERIENCE PEOPLE SEE.
            </span>{" "}
            <span className="text-[clamp(1.6875rem,2.7vw,2.25rem)] font-bold leading-[1.06] text-[#22d3ee] [text-shadow:0_0_0.5em_rgba(34,211,238,0.35)]">
              THE SYSTEMS THAT MAKE IT WORK.
            </span>
          </h2>

          <p className="mt-5 max-w-xl text-sm leading-relaxed text-slate-300/85 sm:text-base">
            Good software brings together a clear experience and dependable
            engineering. From the interface people use to the logic and data
            working behind it, every part should serve a real purpose.
          </p>

          <div className="mt-10 border-t border-cyan-300/15 pt-6">
            <p className="max-w-md font-mono text-sm tracking-tight text-cyan-100/85 sm:font-sans sm:text-base">
              The best solution is not the most complicated one. It is the one
              that makes the right things easier.
            </p>
          </div>
        </div>

        {/* ---- col-span-7 : the vertical dock ---- */}
        <div className="mt-14 lg:col-span-7 lg:mt-0 motion-safe:lg:flex motion-safe:lg:h-full motion-safe:lg:flex-col motion-safe:lg:justify-start motion-safe:lg:pb-8 motion-safe:lg:pt-12 motion-safe:xl:pt-16">
          {/*
            `flex-1` + `min-h-0` on every card is what guarantees the brief's
            "all five fit inside 100vh with zero bottom clipping". The five
            cards divide whatever height is left after the top and bottom
            padding and the four 3px gaps, so their total is the container
            height by construction - it cannot overrun at any viewport size,
            and there is no magic max-height to keep in sync with the copy.
          */}
          <ul className="relative flex list-none flex-col gap-3 p-0 motion-safe:lg:min-h-0 motion-safe:lg:flex-1 motion-safe:lg:gap-[3px]">
            {CAPABILITIES.map((item) => (
              <li
                key={item.number}
                data-dock-card
                className="w-full will-change-transform [backface-visibility:hidden] motion-safe:lg:min-h-0 motion-safe:lg:flex-1"
              >
                <article className={CARD_SURFACE}>
                  <span
                    aria-hidden="true"
                    className="shrink-0 select-none text-3xl font-black leading-none tracking-tighter text-cyan-200/25 sm:text-4xl lg:text-[26px] 2xl:text-[30px]"
                  >
                    {item.number}
                  </span>

                  <div className="min-w-0 flex-1">
                    <h3 className="text-[19px] font-bold leading-snug tracking-tight text-white sm:text-[21px] lg:text-[17px] lg:leading-[1.25] 2xl:text-[18px]">
                      {item.title}
                    </h3>

                    <p className="mt-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-300 drop-shadow-[0_0_8px_rgba(34,211,238,0.5)] sm:text-[12px] lg:mt-0.5 lg:text-[10px] lg:tracking-[0.1em] 2xl:text-[11px] 2xl:tracking-[0.14em]">
                      {item.label}
                    </p>

                    <p className="mt-2 text-[15px] leading-[1.6] text-slate-300/85 lg:mt-1.5 lg:text-[13.5px] lg:leading-[1.5] 2xl:text-[14.5px]">
                      {item.body}
                    </p>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
