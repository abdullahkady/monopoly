/**
 * Original inline-SVG drawings in the spirit of the classic board: simple ink line work and flat colour.
 * Every drawing scales with its box (width/height 100% unless sized by the caller).
 */
import type { SVGProps } from 'react';

type ArtProps = SVGProps<SVGSVGElement>;

const INK = '#1b1712';

function Svg({ viewBox, children, ...rest }: ArtProps & { viewBox: string }) {
  return (
    <svg viewBox={viewBox} aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

export function Locomotive(props: ArtProps) {
  return (
    <Svg viewBox="0 0 64 44" {...props}>
      <g stroke={INK} strokeWidth="2" strokeLinejoin="round" fill={INK}>
        <path d="M6 30V18h20V8h14v22Z" />
        <path d="M40 30h14l4 6H40Z" />
        <path d="M8 12h10l-2 6h-6Z" />
        <rect x="4" y="9" width="16" height="3" />
        <path d="M44 14h8v16h-8Z" />
        <path d="M2 36h58" strokeWidth="3" />
      </g>
      <g fill="#fffaeb" stroke={INK} strokeWidth="2">
        <circle cx="14" cy="36" r="5.5" />
        <circle cx="28" cy="36" r="5.5" />
        <circle cx="46" cy="38" r="3.5" />
        <rect x="29" y="12" width="8" height="7" fill="#f4dd48" />
      </g>
      <g fill={INK}>
        <circle cx="14" cy="36" r="1.6" />
        <circle cx="28" cy="36" r="1.6" />
      </g>
    </Svg>
  );
}

export function LightBulb(props: ArtProps) {
  return (
    <Svg viewBox="-4 -4 48 60" {...props}>
      <g stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        <path d="M6 7 2 3 M34 7l4-4 M20 2V-2 M2 18H-2 M38 18h4" stroke="#e0a21b" strokeWidth="2.4" />
        <path d="M20 4C11 4 5 10.5 5 19c0 6 3 9 6 13 1.5 2 2 4 2 6h14c0-2 .5-4 2-6 3-4 6-7 6-13 0-8.5-6-15-15-15Z" fill="#fde96b" />
        <path d="M16 38 14 26l3 3 3-4 3 4 3-3-2 12" fill="none" strokeWidth="1.5" />
        <path d="M13 38h14v4H13Zm1 4h12v4H14Zm1 4h10l-2 5h-6Z" fill="#a9adb2" />
      </g>
    </Svg>
  );
}

export function Faucet(props: ArtProps) {
  return (
    <Svg viewBox="0 0 56 52" {...props}>
      <g stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        <path d="M2 14h12v12H2Z" fill="#a9adb2" />
        <path d="M14 16h22c8 0 12 4 12 12v6H38v-4c0-3-1-4-4-4H14Z" fill="#c9ccd0" />
        <path d="M24 16V9 M17 7h14" fill="none" strokeWidth="3" />
        <circle cx="24" cy="6" r="2.5" fill="#a9adb2" />
        <path d="M43 40c-3 4.4-4 6.6-4 8.4a4 4 0 0 0 8 0c0-1.8-1-4-4-8.4Z" fill="#5aa9e6" />
      </g>
    </Svg>
  );
}

export function TreasureChest(props: ArtProps) {
  return (
    <Svg viewBox="0 0 60 46" {...props}>
      <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round">
        <path d="M6 20C6 8 14 4 30 4s24 4 24 16Z" fill="#2a6fb5" />
        <path d="M4 20h52v22H4Z" fill="#2a6fb5" />
        <path d="M18 5.5V42 M42 5.5V42" stroke="#e0a21b" strokeWidth="3.2" />
        <path d="M4 20h52" strokeWidth="3" />
        <rect x="25" y="16" width="10" height="11" rx="1.5" fill="#f4dd48" />
        <circle cx="30" cy="21" r="1.6" fill={INK} stroke="none" />
      </g>
      <g fill="#f4dd48" stroke={INK} strokeWidth="1.2">
        <circle cx="12" cy="18" r="3" />
        <circle cx="48" cy="17" r="3" />
      </g>
    </Svg>
  );
}

export function DiamondRing(props: ArtProps) {
  return (
    <Svg viewBox="0 0 44 52" {...props}>
      <g stroke={INK} strokeWidth="2" strokeLinejoin="round">
        <circle cx="22" cy="34" r="14" fill="none" stroke="#e0a21b" strokeWidth="5" />
        <circle cx="22" cy="34" r="14" fill="none" strokeWidth="1.2" />
        <path d="M12 9h20l6 7-16 12L6 16Z" fill="#dff3ff" />
        <path d="M6 16h32 M17 9l-3 7 8 12 8-12-3-7" fill="none" strokeWidth="1.3" />
      </g>
    </Svg>
  );
}

export function TaxDiamond(props: ArtProps) {
  return (
    <Svg viewBox="0 0 40 40" {...props}>
      <path d="M20 2 38 20 20 38 2 20Z" fill={INK} />
      <path d="M20 9 31 20 20 31 9 20Z" fill="none" stroke="#fffaeb" strokeWidth="1.6" />
    </Svg>
  );
}

export function ChanceMark({ color = '#d2232a', ...props }: ArtProps & { color?: string }) {
  return (
    <Svg viewBox="0 0 40 60" {...props}>
      <text
        x="20"
        y="50"
        textAnchor="middle"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontWeight="900"
        fontSize="58"
        fill={color}
        stroke={INK}
        strokeWidth="2.2"
        paintOrder="stroke fill"
      >
        ?
      </text>
    </Svg>
  );
}

export function RoadsterCar(props: ArtProps) {
  return (
    <Svg viewBox="0 0 80 44" {...props}>
      <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
        <path d="M4 30c0-6 3-9 10-10l12-2 8-9h16l8 9c8 1 15 3 17 6 1.5 2 1.5 4 1 6Z" fill="#d2232a" />
        <path d="M36 10h12l6 8H31Z" fill="#cfe6f5" />
        <path d="M42 10v8" />
        <path d="M2 30h76" strokeWidth="2.6" />
      </g>
      <g stroke={INK} strokeWidth="2.2">
        <circle cx="20" cy="32" r="8" fill="#2a2622" />
        <circle cx="62" cy="32" r="8" fill="#2a2622" />
        <circle cx="20" cy="32" r="3" fill="#d9dcdf" />
        <circle cx="62" cy="32" r="3" fill="#d9dcdf" />
      </g>
    </Svg>
  );
}

export function Policeman(props: ArtProps) {
  return (
    <Svg viewBox="0 0 60 70" {...props}>
      <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
        {/* pointing arm */}
        <path d="M34 30 54 18" strokeWidth="6" stroke="#1d3f7a" />
        <path d="M34 30 54 18" fill="none" />
        <circle cx="56" cy="17" r="3" fill="#f6dcc0" />
        {/* body */}
        <path d="M16 68 18 34c0-4 3-6 7-6h8c4 0 7 2 7 6l2 34Z" fill="#1d3f7a" />
        <path d="M29 30v38" strokeWidth="1.3" />
        <circle cx="25" cy="40" r="1.2" fill="#e0a21b" />
        <circle cx="25" cy="48" r="1.2" fill="#e0a21b" />
        <path d="M18 36 10 52" strokeWidth="6" stroke="#1d3f7a" />
        {/* head */}
        <circle cx="29" cy="20" r="8" fill="#f6dcc0" />
        <path d="M22 23c3 2.6 11 2.6 14 0" fill="none" strokeWidth="1.6" />
        <path d="M19 13c0-6 5-10 10-10s10 4 10 10Z" fill="#1d3f7a" />
        <path d="M17 13h24" strokeWidth="3" />
        <circle cx="29" cy="8" r="2" fill="#e0a21b" />
      </g>
    </Svg>
  );
}

export function GoArrow(props: ArtProps) {
  return (
    <Svg viewBox="0 0 100 100" {...props}>
      <text
        x="50"
        y="58"
        textAnchor="middle"
        fontFamily="'Futura', 'Avenir Next Condensed', 'Arial Black', sans-serif"
        fontWeight="900"
        fontSize="46"
        fill="#d2232a"
        stroke={INK}
        strokeWidth="2"
        paintOrder="stroke fill"
      >
        GO
      </text>
      <path d="M8 80 30 68v7h62v10H30v7Z" fill="#d2232a" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    </Svg>
  );
}

export function JailBars(props: ArtProps) {
  return (
    <Svg viewBox="0 0 100 100" {...props}>
      <rect x="10" y="10" width="80" height="80" fill="#f58a1f" stroke={INK} strokeWidth="3" />
      <rect x="20" y="20" width="60" height="60" fill="#fbe3c3" stroke={INK} strokeWidth="2.5" />
      <g stroke={INK} strokeWidth="3.5">
        {[30, 40, 50, 60, 70].map((x) => (
          <line key={x} x1={x} y1="20" x2={x} y2="80" />
        ))}
      </g>
    </Svg>
  );
}

/** Classic plastic house (green) or hotel (red) piece. */
export function HousePiece({ hotel, ...props }: ArtProps & { hotel?: boolean }) {
  if (hotel) {
    return (
      <Svg viewBox="0 0 40 24" {...props}>
        <path d="M2 10 8 2h24l6 8v12H2Z" fill="#d2232a" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <path d="M2 10h36" stroke="#7d0c10" strokeWidth="1.5" />
        <path d="M6 9 10 4h8" stroke="#ff8a8e" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </Svg>
    );
  }
  return (
    <Svg viewBox="0 0 24 24" {...props}>
      <path d="M2 11 12 2l10 9v11H2Z" fill="#1f9d55" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M2 11h20" stroke="#0d5a2d" strokeWidth="1.4" />
      <path d="M5 9.5 11 4.5" stroke="#8fe0ad" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </Svg>
  );
}
