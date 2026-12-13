/**
 * Decorative vector artwork for the Skills & Tech Stack diorama.
 *
 * Everything in this module is presentational: no state, no effects, no
 * event handlers. It is split out of `SkillsPreview` purely so the section
 * file stays readable — the diagrams are long, and they never change.
 *
 * Two deliberate rules hold across every drawing here:
 *
 * 1. No CSS `filter` glow sits on anything that animates. A drop-shadow on a
 *    rotating element forces the browser to re-rasterise the filter on every
 *    frame. The static card diagrams can afford one (painted once); the
 *    orbital core instead fakes its glow with a wide, low-opacity "halo"
 *    stroke drawn underneath the crisp stroke, so the whole sphere rasterises
 *    once and the 38s rotation is a pure compositor transform.
 * 2. Strokes use `vectorEffect="non-scaling-stroke"` nowhere — these SVGs
 *    scale with their container, and hairlines that refuse to scale read as
 *    inconsistent weight between the desktop and mobile layouts.
 */

const DIAGRAM_GLOW = "[filter:drop-shadow(0_0_6px_rgba(34,211,238,0.45))]";

/* ------------------------------------------------------------------ *
 * Hexagonal badge glyphs
 * ------------------------------------------------------------------ */

/** React's electron-orbit mark: a nucleus inside three crossed ellipses. */
export function AtomGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-[18px] w-[18px]">
      <circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none" />
      <ellipse cx="12" cy="12" rx="10" ry="4.1" />
      <ellipse cx="12" cy="12" rx="10" ry="4.1" transform="rotate(60 12 12)" />
      <ellipse cx="12" cy="12" rx="10" ry="4.1" transform="rotate(-60 12 12)" />
    </svg>
  );
}

/** Database: the classic stacked-cylinder silhouette. */
export function CylinderGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" className="h-[18px] w-[18px]">
      <ellipse cx="12" cy="6.2" rx="7" ry="2.9" />
      <path d="M5 6.2v11.6c0 1.6 3.13 2.9 7 2.9s7-1.3 7-2.9V6.2" />
      <path d="M5 12c0 1.6 3.13 2.9 7 2.9s7-1.3 7-2.9" />
    </svg>
  );
}

/** Git: two commits on a trunk with a third branching away. */
export function BranchGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" className="h-[18px] w-[18px]">
      <circle cx="7" cy="5.8" r="2.1" />
      <circle cx="7" cy="18.2" r="2.1" />
      <circle cx="17" cy="7.6" r="2.1" />
      <path d="M7 7.9v8.2" />
      <path d="M7 13.4c0-3.2 2.6-5.8 7.9-5.8" />
    </svg>
  );
}

/** QA verified: a shield carrying a check. */
export function ShieldCheckGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
      <path d="M12 2.8 19.4 6v5.4c0 4.4-3.1 8-7.4 9.4-4.3-1.4-7.4-5-7.4-9.4V6Z" />
      <path d="M8.9 12.1 11.2 14.4 15.4 10" />
    </svg>
  );
}

/** Docker: stacked containers on a hull line. */
export function ContainerGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
      <rect x="4.2" y="10.4" width="4.3" height="4.3" rx="0.6" />
      <rect x="9.8" y="10.4" width="4.3" height="4.3" rx="0.6" />
      <rect x="15.4" y="10.4" width="4.3" height="4.3" rx="0.6" />
      <rect x="9.8" y="5.3" width="4.3" height="4.3" rx="0.6" />
      <path d="M2.6 16.6h18.8c0 2.6-2.3 4.6-5.6 4.6H8.2c-3.3 0-5.6-2-5.6-4.6Z" />
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * Card wireframe diagrams
 * ------------------------------------------------------------------ */

type DiagramProps = { className?: string };

const svgBase = "h-auto w-full max-w-[128px]";

/**
 * Card 01 — client architecture.
 *
 * A browser chrome containing an isometric wireframe cube, with a component
 * tree branching underneath it.
 */
export function FrontendDiagram({ className }: DiagramProps) {
  return (
    <svg
      viewBox="0 0 128 136"
      fill="none"
      stroke="#22D3EE"
      strokeWidth="1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={[svgBase, DIAGRAM_GLOW, className].filter(Boolean).join(" ")}
    >
      {/* browser chrome */}
      <rect x="6" y="8" width="116" height="60" rx="4" opacity="0.55" />
      <path d="M6 20h116" opacity="0.4" />
      <circle cx="14" cy="14" r="1.7" opacity="0.7" />
      <circle cx="21" cy="14" r="1.7" opacity="0.5" />
      <circle cx="28" cy="14" r="1.7" opacity="0.35" />

      {/* isometric cube */}
      <path d="M64 27 80 36.5V55.5L64 65 48 55.5V36.5Z" opacity="0.9" />
      <path d="M64 46 80 36.5" opacity="0.6" />
      <path d="M64 46 48 36.5" opacity="0.6" />
      <path d="M64 46V65" opacity="0.6" />
      <circle cx="64" cy="46" r="1.6" fill="#22D3EE" stroke="none" opacity="0.9" />

      {/* component tree */}
      <rect x="51" y="78" width="26" height="11" rx="2.5" opacity="0.8" />
      <path d="M64 89v8" opacity="0.45" />
      <path d="M26 97h76" opacity="0.45" />
      <path d="M26 97v7M64 97v7M102 97v7" opacity="0.45" />
      <rect x="14" y="104" width="24" height="11" rx="2.5" opacity="0.65" />
      <rect x="52" y="104" width="24" height="11" rx="2.5" opacity="0.65" />
      <rect x="90" y="104" width="24" height="11" rx="2.5" opacity="0.65" />
      <path d="M20 122h12M58 122h12M96 122h12" opacity="0.28" />
    </svg>
  );
}

/**
 * Card 02 — systems and AI integration.
 *
 * A hexagonal API hub wired by right-angled circuit traces to a database, a
 * mobile client and an LLM service node.
 */
export function BackendDiagram({ className }: DiagramProps) {
  return (
    <svg
      viewBox="0 0 128 136"
      fill="none"
      stroke="#22D3EE"
      strokeWidth="1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={[svgBase, DIAGRAM_GLOW, className].filter(Boolean).join(" ")}
    >
      {/* circuit traces */}
      <path d="M50 58 40 48H26v-7" opacity="0.4" />
      <path d="M50 78 40 88H27v6" opacity="0.4" />
      <path d="M78 58 89 47h13v-6" opacity="0.4" />
      <circle cx="40" cy="48" r="1.4" fill="#22D3EE" stroke="none" opacity="0.65" />
      <circle cx="40" cy="88" r="1.4" fill="#22D3EE" stroke="none" opacity="0.65" />
      <circle cx="89" cy="47" r="1.4" fill="#22D3EE" stroke="none" opacity="0.65" />

      {/* central API hub */}
      <path d="M64 50 79.6 59v18L64 86 48.4 77V59Z" opacity="0.9" />
      <circle cx="64" cy="68" r="6.4" opacity="0.6" />
      <circle cx="64" cy="68" r="2" fill="#22D3EE" stroke="none" opacity="0.9" />

      {/* database node */}
      <ellipse cx="26" cy="20" rx="10" ry="3.9" opacity="0.75" />
      <path d="M16 20v13c0 2.2 4.48 3.9 10 3.9s10-1.7 10-3.9V20" opacity="0.75" />
      <path d="M16 27c0 2.2 4.48 3.9 10 3.9S36 29.2 36 27" opacity="0.45" />

      {/* mobile client node */}
      <rect x="15" y="94" width="24" height="36" rx="4" opacity="0.75" />
      <path d="M23 99h8" opacity="0.5" />
      <path d="M21 108h12M21 114h12M21 120h7" opacity="0.35" />

      {/* LLM service node */}
      <circle cx="102" cy="26" r="11" opacity="0.7" />
      <path d="M102 17.5v17M93.5 26h17" opacity="0.45" />
      <path d="M96 20l12 12M108 20 96 32" opacity="0.3" />
      <circle cx="102" cy="26" r="2.6" fill="#22D3EE" stroke="none" opacity="0.85" />
    </svg>
  );
}

/**
 * Card 03 — quality and reliability.
 *
 * A three-stage verification pipeline resolving into a passed check node.
 */
export function QualityDiagram({ className }: DiagramProps) {
  return (
    <svg
      viewBox="0 0 128 136"
      fill="none"
      stroke="#22D3EE"
      strokeWidth="1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={[svgBase, DIAGRAM_GLOW, className].filter(Boolean).join(" ")}
    >
      {/* stage 1 */}
      <rect x="8" y="6" width="80" height="24" rx="4" opacity="0.7" />
      <path d="M17 14h30M17 22h20" opacity="0.4" />
      <circle cx="104" cy="18" r="3.2" opacity="0.75" />
      <path d="M48 30v10" opacity="0.4" />
      <circle cx="48" cy="35" r="1.5" fill="#22D3EE" stroke="none" opacity="0.6" />

      {/* stage 2 */}
      <rect x="8" y="40" width="80" height="24" rx="4" opacity="0.7" />
      <path d="M17 48h36M17 56h24" opacity="0.4" />
      <circle cx="104" cy="52" r="3.2" opacity="0.75" />
      <path d="M48 64v10" opacity="0.4" />
      <circle cx="48" cy="69" r="1.5" fill="#22D3EE" stroke="none" opacity="0.6" />

      {/* stage 3 */}
      <rect x="8" y="74" width="80" height="24" rx="4" opacity="0.7" />
      <path d="M17 82h26M17 90h32" opacity="0.4" />
      <circle cx="104" cy="86" r="3.2" opacity="0.75" />
      <path d="M48 98v8" opacity="0.4" />

      {/* verified node */}
      <circle cx="48" cy="118" r="12" opacity="0.95" />
      <path d="M41.8 118.2 46.3 122.7 54.6 113.4" strokeWidth="1.4" />
      <circle cx="48" cy="118" r="16.5" opacity="0.25" />
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * Central orbital wireframe core
 * ------------------------------------------------------------------ */

/**
 * The rotating sphere that sits behind the three cards on `lg+`.
 *
 * Drawn twice: a wide translucent "halo" pass underneath a crisp pass, which
 * reads as a glow without a CSS filter. That matters because this element
 * rotates continuously — a filtered layer would repaint every frame, while a
 * plain one is promoted once and then only transformed.
 */
function OrbitalSphere() {
  const rings = [
    { r: 164, o: 0.3 },
    { r: 132, o: 0.22 },
    { r: 92, o: 0.16 },
    { r: 52, o: 0.12 },
  ];
  const lat = [
    { rx: 164, ry: 54 },
    { rx: 164, ry: 108 },
  ];
  const lon = [
    { rx: 54, ry: 164 },
    { rx: 108, ry: 164 },
  ];

  return (
    <svg
      viewBox="0 0 340 340"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className="h-full w-full"
    >
      {/* halo pass */}
      <g stroke="#22D3EE" strokeWidth="3.5" opacity="0.1">
        <circle cx="170" cy="170" r="164" />
        <circle cx="170" cy="170" r="92" />
      </g>
      {/* crisp pass */}
      <g stroke="#22D3EE" strokeWidth="1">
        {rings.map((ring) => (
          <circle key={`r-${ring.r}`} cx="170" cy="170" r={ring.r} opacity={ring.o} />
        ))}
        {lat.map((e) => (
          <ellipse key={`lat-${e.ry}`} cx="170" cy="170" rx={e.rx} ry={e.ry} opacity="0.18" />
        ))}
        {lon.map((e) => (
          <ellipse key={`lon-${e.rx}`} cx="170" cy="170" rx={e.rx} ry={e.ry} opacity="0.18" />
        ))}
      </g>
      {/* surface nodes */}
      <g fill="#67E8F9" stroke="none">
        <circle cx="334" cy="170" r="2.4" opacity="0.8" />
        <circle cx="170" cy="6" r="2.4" opacity="0.55" />
        <circle cx="54" cy="252" r="2" opacity="0.45" />
        <circle cx="262" cy="78" r="2" opacity="0.5" />
      </g>
    </svg>
  );
}

/**
 * Sphere plus the static circuit traces that reach toward the three cards.
 *
 * The traces and their `01` / `02` / `03` markers live outside the rotating
 * group on purpose: rotating text would be unreadable, and the traces have to
 * keep pointing at fixed card positions.
 */
export function OrbitalCore() {
  const markerFont = "ui-monospace, SFMono-Regular, Menlo, monospace";

  return (
    <div className="relative h-[420px] w-[520px]">
      <svg
        viewBox="0 0 520 420"
        fill="none"
        aria-hidden="true"
        focusable="false"
        className="absolute inset-0 h-full w-full"
      >
        <g stroke="#22D3EE" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" opacity="0.35">
          <path d="M144 94 96 46H14" />
          <path d="M376 94 424 46h82" />
          <path d="M260 374v30h-74" />
        </g>
        <g fill="#22D3EE" stroke="none" opacity="0.7">
          <circle cx="96" cy="46" r="2.6" />
          <circle cx="424" cy="46" r="2.6" />
          <circle cx="260" cy="404" r="2.6" />
        </g>
        <g fill="#67E8F9" fontFamily={markerFont} fontSize="10" letterSpacing="1.6" opacity="0.6">
          <text x="18" y="38">01</text>
          <text x="488" y="38">02</text>
          <text x="190" y="394">03</text>
        </g>
      </svg>

      {/*
        Centring and rotation sit on separate elements. Tailwind's
        `-translate-*` utilities compile to the standalone `translate`
        property while the keyframes drive `transform`; keeping them apart
        means neither can ever be clobbered by the other.
      */}
      <div className="absolute left-1/2 top-1/2 h-[340px] w-[340px] -translate-x-1/2 -translate-y-1/2">
        <div className="mhk-orbit-spin h-full w-full [will-change:transform]">
          <OrbitalSphere />
        </div>
      </div>
    </div>
  );
}
