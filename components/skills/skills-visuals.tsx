/**
 * Decorative vector artwork for the Skills & Tech Stack diorama.
 *
 * Everything here is presentational: no state, no effects, no handlers. It is
 * split out of `SkillsPreview` purely so the section file stays readable.
 *
 * Three rules hold across every drawing:
 *
 * 1. Every animation is a CSS keyframe declared in the section's scoped
 *    <style> block, never a JS tick. The classes are named `mhk-*` and are
 *    all switched off together under `prefers-reduced-motion`.
 * 2. Animated paths carry `pathLength="100"`. That normalises the geometry so
 *    `stroke-dasharray: 8 92` means "a dash covering 8% of this path"
 *    regardless of its real length, and one shared `mhkTravel` keyframe
 *    (dashoffset 100 -> 0) drives every travelling pulse exactly once per
 *    cycle. Without it each path would need its own hand-measured numbers.
 * 3. No CSS `filter` sits on anything that moves. A drop-shadow on a rotating
 *    or pulsing element forces the filter to re-rasterise every frame; the
 *    orbital core fakes its glow with a wide low-opacity halo stroke instead,
 *    so it rasterises once and rotation stays a pure compositor transform.
 */

import type { ReactNode } from "react";

const DIAGRAM_GLOW = "[filter:drop-shadow(0_0_6px_rgba(34,211,238,0.45))]";
const CYAN = "#22D3EE";

/* ------------------------------------------------------------------ *
 * Hexagonal badge glyphs
 * ------------------------------------------------------------------ */

const glyph = "h-[18px] w-[18px]";

/** React's electron-orbit mark: a nucleus inside three crossed ellipses. */
export function AtomGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" className={glyph}>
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
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" className={glyph}>
      <ellipse cx="12" cy="6.2" rx="7" ry="2.9" />
      <path d="M5 6.2v11.6c0 1.6 3.13 2.9 7 2.9s7-1.3 7-2.9V6.2" />
      <path d="M5 12c0 1.6 3.13 2.9 7 2.9s7-1.3 7-2.9" />
    </svg>
  );
}

/** Git: two commits on a trunk with a third branching away. */
export function BranchGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" className={glyph}>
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
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className={glyph}>
      <path d="M12 2.8 19.4 6v5.4c0 4.4-3.1 8-7.4 9.4-4.3-1.4-7.4-5-7.4-9.4V6Z" />
      <path d="M8.9 12.1 11.2 14.4 15.4 10" />
    </svg>
  );
}

/** Docker: stacked containers on a hull line. */
export function ContainerGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" className={glyph}>
      <rect x="4.2" y="10.4" width="4.3" height="4.3" rx="0.6" />
      <rect x="9.8" y="10.4" width="4.3" height="4.3" rx="0.6" />
      <rect x="15.4" y="10.4" width="4.3" height="4.3" rx="0.6" />
      <rect x="9.8" y="5.3" width="4.3" height="4.3" rx="0.6" />
      <path d="M2.6 16.6h18.8c0 2.6-2.3 4.6-5.6 4.6H8.2c-3.3 0-5.6-2-5.6-4.6Z" />
    </svg>
  );
}

/** Cloud deployment: a cloud with an upload arrow. */
export function CloudGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" className={glyph}>
      <path d="M7.1 18.4a4.1 4.1 0 0 1-.5-8.17 5.3 5.3 0 0 1 10.24-1.1 3.85 3.85 0 0 1 .66 7.6" />
      <path d="M12 21.2v-8.1" />
      <path d="m9.2 15.6 2.8-2.8 2.8 2.8" />
    </svg>
  );
}

/** Gemini / AI: a four-point spark. */
export function SparkGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" className={glyph}>
      <path d="M12 2.9c0 4.7 1.9 6.6 6.6 6.6-4.7 0-6.6 1.9-6.6 6.6 0-4.7-1.9-6.6-6.6-6.6 4.7 0 6.6-1.9 6.6-6.6Z" />
      <path d="M18.3 15.2c0 2.2.9 3.1 3.1 3.1-2.2 0-3.1.9-3.1 3.1 0-2.2-.9-3.1-3.1-3.1 2.2 0 3.1-.9 3.1-3.1Z" />
    </svg>
  );
}

/** Automation: a large gear meshed with a smaller one. */
export function GearsGlyph() {
  const teeth = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" className={glyph}>
      <circle cx="9.4" cy="9.4" r="4.1" />
      <circle cx="9.4" cy="9.4" r="1.5" />
      {teeth.map((deg) => (
        <path key={deg} d="M9.4 4.3V2.6" transform={`rotate(${deg} 9.4 9.4)`} />
      ))}
      <circle cx="17.3" cy="17.3" r="2.5" />
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <path key={`s-${deg}`} d="M17.3 14.1v-1.3" transform={`rotate(${deg} 17.3 17.3)`} />
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * Card wireframe diagrams
 * ------------------------------------------------------------------ */

type DiagramProps = { className?: string };

function Frame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 128 136"
      fill="none"
      stroke={CYAN}
      strokeWidth="1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={["h-auto w-full max-w-[128px]", DIAGRAM_GLOW, className].filter(Boolean).join(" ")}
    >
      {children}
    </svg>
  );
}

/**
 * Card 01 — client architecture.
 *
 * Browser chrome around a levitating isometric cube, with signal pulses
 * running down the component tree beneath it.
 */
export function FrontendDiagram({ className }: DiagramProps) {
  return (
    <Frame className={className}>
      <rect x="6" y="8" width="116" height="60" rx="4" opacity="0.55" />
      <path d="M6 20h116" opacity="0.4" />
      <circle cx="14" cy="14" r="1.7" opacity="0.7" />
      <circle cx="21" cy="14" r="1.7" opacity="0.5" />
      <circle cx="28" cy="14" r="1.7" opacity="0.35" />

      {/* levitating isometric cube */}
      <g className="mhk-levitate">
        <path d="M64 27 80 36.5V55.5L64 65 48 55.5V36.5Z" opacity="0.9" />
        <path d="M64 46 80 36.5" opacity="0.6" />
        <path d="M64 46 48 36.5" opacity="0.6" />
        <path d="M64 46V65" opacity="0.6" />
        <circle cx="64" cy="46" r="1.6" fill={CYAN} stroke="none" opacity="0.9" />
      </g>

      {/* component tree */}
      <rect x="51" y="78" width="26" height="11" rx="2.5" opacity="0.8" />
      <path d="M64 89v8" opacity="0.4" />
      <path d="M26 97h76" opacity="0.4" />
      <path d="M26 97v7M64 97v7M102 97v7" opacity="0.4" />
      <rect x="14" y="104" width="24" height="11" rx="2.5" opacity="0.6" />
      <rect x="52" y="104" width="24" height="11" rx="2.5" opacity="0.6" />
      <rect x="90" y="104" width="24" height="11" rx="2.5" opacity="0.6" />

      {/* signal pulses flowing down each branch */}
      <path className="mhk-packet" pathLength="100" d="M64 89v8H26v7" strokeWidth="1.6" />
      <path className="mhk-packet" pathLength="100" style={{ animationDelay: "0.8s" }} d="M64 89v15" strokeWidth="1.6" />
      <path className="mhk-packet" pathLength="100" style={{ animationDelay: "1.6s" }} d="M64 89v8h38v7" strokeWidth="1.6" />
    </Frame>
  );
}

/**
 * Card 02 — systems and AI logic.
 *
 * A hexagonal API hub with a pinging outer ring, streaming data packets out
 * to a mobile client, a Gemini node and a Java service.
 */
export function BackendDiagram({ className }: DiagramProps) {
  return (
    <Frame className={className}>
      {/* circuit lines */}
      <path d="M50 58 40 48H26v-7" opacity="0.35" />
      <path d="M50 78 40 88H27v6" opacity="0.35" />
      <path d="M78 58 89 47h13v-6" opacity="0.35" />

      {/* streaming data packets */}
      <path className="mhk-packet" pathLength="100" d="M50 58 40 48H26v-7" strokeWidth="1.7" />
      <path className="mhk-packet" pathLength="100" style={{ animationDelay: "0.9s" }} d="M50 78 40 88H27v6" strokeWidth="1.7" />
      <path className="mhk-packet" pathLength="100" style={{ animationDelay: "1.7s" }} d="M78 58 89 47h13v-6" strokeWidth="1.7" />

      {/* pinging hub */}
      <circle className="mhk-ping" cx="64" cy="68" r="19" opacity="0.5" />
      <path d="M64 50 79.6 59v18L64 86 48.4 77V59Z" opacity="0.9" />
      <circle cx="64" cy="68" r="6.4" opacity="0.55" />
      <circle cx="64" cy="68" r="2" fill={CYAN} stroke="none" opacity="0.9" />

      {/* java service node */}
      <rect x="15" y="12" width="22" height="22" rx="3" opacity="0.7" />
      <path d="M21 19h10M21 24h7" opacity="0.4" />
      <path d="M26 29v2" opacity="0.4" />

      {/* mobile client node */}
      <rect x="15" y="94" width="24" height="36" rx="4" opacity="0.72" />
      <path d="M23 99h8" opacity="0.5" />
      <path d="M21 108h12M21 114h12M21 120h7" opacity="0.32" />

      {/* gemini spark node */}
      <circle cx="102" cy="26" r="11" opacity="0.65" />
      <path d="M102 16c0 6.2 2.5 8.7 8.7 8.7-6.2 0-8.7 2.5-8.7 8.7 0-6.2-2.5-8.7-8.7-8.7 6.2 0 8.7-2.5 8.7-8.7Z" opacity="0.8" />
    </Frame>
  );
}

/**
 * Card 03 — data and infrastructure.
 *
 * A wireframe database cylinder whose storage rings pulse in sequence,
 * shipping packets across to a hovering deployment container.
 */
export function DatabaseDiagram({ className }: DiagramProps) {
  return (
    <Frame className={className}>
      {/* database cylinder */}
      <ellipse cx="36" cy="18" rx="24" ry="8" opacity="0.8" />
      <path d="M12 18v52c0 4.4 10.75 8 24 8s24-3.6 24-8V18" opacity="0.8" />
      <ellipse className="mhk-store" cx="36" cy="35" rx="24" ry="8" opacity="0.22" />
      <ellipse className="mhk-store" style={{ animationDelay: "0.42s" }} cx="36" cy="52" rx="24" ry="8" opacity="0.22" />
      <ellipse className="mhk-store" style={{ animationDelay: "0.84s" }} cx="36" cy="69" rx="24" ry="8" opacity="0.22" />

      {/* transfer rail */}
      <path d="M60 46h18v-8h28" opacity="0.32" />
      <path className="mhk-packet" pathLength="100" d="M60 46h18v-8h28" strokeWidth="1.7" />
      <path d="M60 60h18v10h28" opacity="0.32" />
      <path className="mhk-packet" pathLength="100" style={{ animationDelay: "1.2s" }} d="M60 60h18v10h28" strokeWidth="1.7" />

      {/* hovering deployment container */}
      <g className="mhk-float">
        <path d="M104 22 120 30v16l-16 8-16-8V30Z" opacity="0.85" />
        <path d="M104 38 120 30" opacity="0.5" />
        <path d="M104 38 88 30" opacity="0.5" />
        <path d="M104 38v16" opacity="0.5" />
      </g>

      {/* deploy target */}
      <rect x="88" y="86" width="32" height="20" rx="3" opacity="0.65" />
      <path d="M94 93h20M94 99h12" opacity="0.35" />
      <circle className="mhk-store" style={{ animationDelay: "0.6s" }} cx="114" cy="99" r="2.4" fill={CYAN} stroke="none" opacity="0.3" />

      {/* ground plane */}
      <path d="M10 120h108" opacity="0.2" />
    </Frame>
  );
}

/**
 * Card 04 — quality and verification.
 *
 * A pulse travels the pipeline stage by stage on a 3.2s loop, lighting each
 * node in turn before the verified ring flares at the end of the cycle.
 */
export function QualityDiagram({ className }: DiagramProps) {
  return (
    <Frame className={className}>
      {/* stages */}
      <rect className="mhk-step" x="8" y="6" width="80" height="24" rx="4" opacity="0.7" />
      <path d="M17 14h30M17 22h20" opacity="0.35" />
      <circle className="mhk-step" cx="104" cy="18" r="3.2" opacity="0.7" />

      <rect className="mhk-step" style={{ animationDelay: "0.8s" }} x="8" y="40" width="80" height="24" rx="4" opacity="0.7" />
      <path d="M17 48h36M17 56h24" opacity="0.35" />
      <circle className="mhk-step" style={{ animationDelay: "0.8s" }} cx="104" cy="52" r="3.2" opacity="0.7" />

      <rect className="mhk-step" style={{ animationDelay: "1.6s" }} x="8" y="74" width="80" height="24" rx="4" opacity="0.7" />
      <path d="M17 82h26M17 90h32" opacity="0.35" />
      <circle className="mhk-step" style={{ animationDelay: "1.6s" }} cx="104" cy="86" r="3.2" opacity="0.7" />

      {/* connectors */}
      <path d="M48 30v10M48 64v10M48 98v8" opacity="0.3" />

      {/* the travelling verification pulse */}
      <path className="mhk-pipe" pathLength="100" d="M48 30v10M48 64v10M48 98v8" strokeWidth="1.8" />

      {/* verified node */}
      <circle cx="48" cy="118" r="12" opacity="0.9" />
      <path d="M41.8 118.2 46.3 122.7 54.6 113.4" strokeWidth="1.4" />
      <circle className="mhk-verify" cx="48" cy="118" r="16.5" opacity="0.25" strokeWidth="1.3" />
    </Frame>
  );
}

/* ------------------------------------------------------------------ *
 * Central obsidian + wireframe core
 * ------------------------------------------------------------------ */

const C = 215; // centre of the 430-unit viewBox
const SPHERE_R = 94;

/** Latitude / longitude mesh drawn across the obsidian sphere. */
function SphereMesh() {
  return (
    <svg viewBox="0 0 430 430" fill="none" aria-hidden="true" focusable="false" className="absolute inset-0 h-full w-full">
      <g stroke={CYAN} strokeWidth="0.75" opacity="0.3">
        <circle cx={C} cy={C} r={SPHERE_R} />
        {[26, 56, 80].map((ry) => (
          <ellipse key={`lat-${ry}`} cx={C} cy={C} rx={SPHERE_R} ry={ry} />
        ))}
        {[26, 56, 80].map((rx) => (
          <ellipse key={`lon-${rx}`} cx={C} cy={C} rx={rx} ry={SPHERE_R} />
        ))}
      </g>
      <g stroke={CYAN} strokeWidth="0.6" opacity="0.18">
        <path d={`M${C - SPHERE_R} ${C}h${SPHERE_R * 2}`} />
        <path d={`M${C} ${C - SPHERE_R}v${SPHERE_R * 2}`} />
      </g>
    </svg>
  );
}

/** One tilted orbital ring; the caller supplies the rotation class. */
function OrbitRing({ spin, rx, ry, tilt, opacity }: { spin: string; rx: number; ry: number; tilt: number; opacity: number }) {
  return (
    <div className={`${spin} absolute inset-0 [will-change:transform]`}>
      <svg viewBox="0 0 430 430" fill="none" aria-hidden="true" focusable="false" className="h-full w-full">
        <ellipse
          cx={C}
          cy={C}
          rx={rx}
          ry={ry}
          stroke={CYAN}
          strokeWidth="3"
          opacity={opacity * 0.22}
          transform={`rotate(${tilt} ${C} ${C})`}
        />
        <ellipse
          cx={C}
          cy={C}
          rx={rx}
          ry={ry}
          stroke={CYAN}
          strokeWidth="1"
          opacity={opacity}
          transform={`rotate(${tilt} ${C} ${C})`}
        />
      </svg>
    </div>
  );
}

/**
 * The diorama centrepiece: an obsidian sphere wrapped in a wireframe mesh,
 * circled by three counter-rotating orbital rings, with circuit spokes and
 * numbered telemetry nodes reaching out to each of the four cards.
 */
export function OrbitalCore() {
  const markerFont = "ui-monospace, SFMono-Regular, Menlo, monospace";

  // Spokes leave the sphere on the diagonals and bend out toward each card.
  const spokes = [
    { id: "01", d: "M148 148 84 84H20", nx: 84, ny: 84, tx: 26, ty: 68 },
    { id: "02", d: "M282 148 346 84h64", nx: 346, ny: 84, tx: 380, ty: 68 },
    { id: "03", d: "M148 282 84 346H20", nx: 84, ny: 346, tx: 26, ty: 378 },
    { id: "04", d: "M282 282 346 346h64", nx: 346, ny: 346, tx: 380, ty: 378 },
  ];

  return (
    <div className="relative h-[380px] w-[380px] sm:h-[430px] sm:w-[430px]">
      {/* circuit spokes + telemetry nodes */}
      <svg viewBox="0 0 430 430" fill="none" aria-hidden="true" focusable="false" className="absolute inset-0 h-full w-full">
        <g stroke={CYAN} strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
          {spokes.map((s, i) => (
            <g key={s.id}>
              <path d={s.d} opacity="0.28" />
              <path
                className="mhk-trace"
                pathLength="100"
                d={s.d}
                strokeWidth="1.8"
                opacity="0.85"
                style={{ animationDelay: `${i * 0.9}s` }}
              />
              <circle cx={s.nx} cy={s.ny} r="9.5" fill="#05070C" opacity="0.95" />
              <circle className="mhk-node-glow" cx={s.nx} cy={s.ny} r="9.5" opacity="0.5" style={{ animationDelay: `${i * 0.7}s` }} />
            </g>
          ))}
        </g>
        <g fill="#67E8F9" fontFamily={markerFont} fontSize="11" letterSpacing="1.2" opacity="0.75">
          {spokes.map((s) => (
            <text key={`t-${s.id}`} x={s.tx} y={s.ty}>
              {s.id}
            </text>
          ))}
        </g>
      </svg>

      {/* obsidian sphere */}
      <div
        className="absolute left-1/2 top-1/2 h-[42.5%] w-[42.5%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background:
            "radial-gradient(circle at 35% 35%, rgba(34,211,238,0.22), rgba(7,14,26,0.92) 58%, rgba(2,5,10,0.98) 100%)",
          boxShadow: "0 0 60px rgba(34,211,238,0.22)",
        }}
      />

      <SphereMesh />

      {/*
        Three rings on separate elements, each spun by its own keyframe. The
        rotation lives on a wrapper div rather than the <ellipse> so Tailwind's
        standalone `translate` property and the keyframes' `transform` can
        never clobber one another.
      */}
      <OrbitRing spin="mhk-ring-a" rx={196} ry={72} tilt={-18} opacity={0.34} />
      <OrbitRing spin="mhk-ring-b" rx={196} ry={72} tilt={52} opacity={0.28} />
      <OrbitRing spin="mhk-ring-c" rx={168} ry={112} tilt={104} opacity={0.22} />
    </div>
  );
}
