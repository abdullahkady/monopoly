import styles from './Logo.module.css';

const HEIGHTS = { xs: 22, sm: 30, md: 44, lg: 68 } as const;

/**
 * The red title banner: heavy condensed white lettering with an ink outline on a red bar.
 * Drawn as SVG with `textLength`, so it keeps its proportions whatever fallback font is used.
 */
export function Logo({ size = 'md', tilt, fluid, className }: { size?: keyof typeof HEIGHTS; tilt?: boolean; fluid?: boolean; className?: string }) {
  const h = HEIGHTS[size];
  return (
    <svg
      className={[styles.logo, tilt && styles.tilt, fluid && styles.fluid, className].filter(Boolean).join(' ')}
      viewBox="0 0 320 74"
      height={fluid ? undefined : h}
      role="img"
      aria-label="Monopoly"
    >
      <rect x="2" y="2" width="316" height="70" rx="2" fill="#d2232a" stroke="#1b1712" strokeWidth="4" />
      <rect x="9" y="9" width="302" height="56" fill="none" stroke="#fffaeb" strokeWidth="2.2" />
      <text
        x="160"
        y="55"
        textAnchor="middle"
        textLength="276"
        lengthAdjust="spacingAndGlyphs"
        className={styles.word}
      >
        MONOPOLY
      </text>
    </svg>
  );
}

/** Original "tycoon" flourish: top hat, monocle and moustache in a few ink strokes. */
export function Tycoon({ size = 64, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <g stroke="#1b1712" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
        <path d="M20 25 22 6h20l2 19Z" fill="#1b1712" />
        <path d="M21.5 19h21" stroke="#d2232a" strokeWidth="4" />
        <path d="M12 26c6-2.6 34-2.6 40 0" fill="none" />
        <ellipse cx="32" cy="38" rx="13" ry="12" fill="#f6dcc0" />
        <circle cx="37" cy="36" r="4" fill="none" />
        <path d="M41 38.5 46 50" strokeWidth="1.4" />
        <circle cx="27" cy="36" r="1.2" fill="#1b1712" />
        <circle cx="37" cy="36" r="1.2" fill="#1b1712" />
        <path d="M22 44c3.5 3.6 7.5-1.4 10-1.4s6.5 5 10 1.4c-1.4 4.4-6 4.4-10 2.4-4 2-8.6 2-10-2.4Z" fill="#fffaeb" />
        <path d="M24 56c3-3 13-3 16 0" fill="none" />
      </g>
    </svg>
  );
}
