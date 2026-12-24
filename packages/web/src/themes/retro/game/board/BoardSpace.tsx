import { memo } from 'react';
import {
  formatMoney,
  GROUP_COLORS,
  SPACE_PLACEMENTS,
  spaceShortName,
  type PropertyState,
  type Space,
} from '../../../../core';
import {
  ChanceMark,
  DiamondRing,
  Faucet,
  HousePiece,
  LightBulb,
  Locomotive,
  Policeman,
  RoadsterCar,
  TaxDiamond,
  TreasureChest,
} from './art';
import styles from './BoardSpace.module.css';

export interface SpaceVisual {
  space: Space;
  property: PropertyState | null;
  ownerColor: string | null;
  ownerName: string | null;
  /** Highlight (on offer / being auctioned). */
  highlight: boolean;
  /** Extra text for Free Parking when the jackpot rule is on. */
  pot: number | null;
  incomeTax: number;
  luxuryTax: number;
  goSalary: number;
}

/** The three Chance spaces print their "?" in different colours, as on the classic board. */
const CHANCE_COLORS: Record<number, string> = { 7: '#d6247e', 22: '#2a6fb5', 36: '#f58a1f' };

/** Board names split onto lines like the printed board. */
function boardName(space: Space): string {
  return space.name.toUpperCase();
}

function Name({ space, className }: { space: Space; className?: string }) {
  return (
    <span className={[styles.name, className].filter(Boolean).join(' ')}>
      <span className={styles.full}>{boardName(space)}</span>
      <span className={styles.short}>{spaceShortName(space.index).toUpperCase()}</span>
    </span>
  );
}

function Buildings({ houses }: { houses: number }) {
  if (houses <= 0) return null;
  if (houses >= 5) return <HousePiece hotel className={styles.hotel} />;
  return (
    <>
      {Array.from({ length: houses }, (_, i) => (
        <HousePiece key={i} className={styles.house} />
      ))}
    </>
  );
}

function Edge({ v }: { v: SpaceVisual }) {
  const { space, property } = v;
  const owned = !!property?.owner;
  const price = 'price' in space ? space.price : null;

  let body;
  switch (space.kind) {
    case 'street':
      body = (
        <>
          <span className={styles.band} style={{ background: GROUP_COLORS[space.group] }}>
            <Buildings houses={property?.houses ?? 0} />
          </span>
          <Name space={space} />
        </>
      );
      break;
    case 'railroad':
      body = (
        <>
          <Name space={space} />
          <Locomotive className={styles.art} data-art="rail" />
        </>
      );
      break;
    case 'utility':
      body = (
        <>
          <Name space={space} />
          {space.index === 12 ? <LightBulb className={styles.art} data-art="bulb" /> : <Faucet className={styles.art} data-art="tap" />}
        </>
      );
      break;
    case 'chance':
      body = (
        <>
          <span className={styles.name}>CHANCE</span>
          <ChanceMark className={styles.art} data-art="chance" color={CHANCE_COLORS[space.index]} />
        </>
      );
      break;
    case 'communityChest':
      body = (
        <>
          <span className={styles.name}>
            <span className={styles.full}>COMMUNITY CHEST</span>
            <span className={styles.short}>CHEST</span>
          </span>
          <TreasureChest className={styles.art} data-art="chest" />
          <span className={styles.fine}>Follow instructions on top card</span>
        </>
      );
      break;
    case 'incomeTax':
    case 'luxuryTax': {
      const income = space.kind === 'incomeTax';
      body = (
        <>
          <Name space={space} />
          {income ? <TaxDiamond className={styles.art} data-art="tax" /> : <DiamondRing className={styles.art} data-art="ring" />}
          <span className={styles.price}>
            <span className={styles.full}>Pay </span>
            {formatMoney(income ? v.incomeTax : v.luxuryTax)}
          </span>
        </>
      );
      break;
    }
    default:
      body = <Name space={space} />;
  }

  return (
    <>
      {body}
      {price !== null && !owned && <span className={styles.price}>{formatMoney(price)}</span>}
      {owned && (
        <span
          className={styles.owner}
          data-mortgaged={property?.mortgaged || undefined}
          style={{ ['--o' as string]: v.ownerColor ?? '#777' }}
          aria-hidden
        >
          {property?.mortgaged && <span className={styles.mortgageTag}>M</span>}
        </span>
      )}
    </>
  );
}

/** Corner squares as one 100×100 drawing; diagonal lettering faces the outside corner, like the board. */
function Corner({ v }: { v: SpaceVisual }) {
  const text = { className: styles.svgText, textAnchor: 'middle' as const };
  switch (v.space.kind) {
    case 'go':
      return (
        <svg className={styles.cornerArt} viewBox="0 0 100 100" aria-hidden>
          <g transform="rotate(-45 50 50)">
            <text {...text} x="50" y="24" fontSize="7.4">
              COLLECT {formatMoney(v.goSalary)}.00
            </text>
            <text {...text} x="50" y="32.5" fontSize="7.4">
              SALARY AS YOU PASS
            </text>
            <text {...text} x="50" y="66" fontSize="38" className={styles.goWord} textLength="62" lengthAdjust="spacingAndGlyphs">
              GO
            </text>
          </g>
          <path d="M5 87 27 75v7h66v10H27v7Z" fill="#d2232a" stroke="#1b1712" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case 'jail':
      return (
        <svg className={styles.cornerArt} viewBox="0 0 100 100" aria-hidden>
          <defs>
            <clipPath id="retro-jail-cell">
              <rect x="30" y="0" width="70" height="70" />
            </clipPath>
          </defs>
          <rect x="30" y="0" width="70" height="70" fill="#f58a1f" stroke="#1b1712" strokeWidth="2" />
          <g clipPath="url(#retro-jail-cell)">
            <rect x="38" y="8" width="54" height="54" fill="#fbe3c3" stroke="#1b1712" strokeWidth="2" />
            <g stroke="#1b1712" strokeWidth="2.6">
              {[45, 53, 61, 69, 77, 85].map((x) => (
                <line key={x} x1={x} y1="8" x2={x} y2="62" />
              ))}
            </g>
            <g transform="rotate(45 65 35)">
              <rect x="25" y="28" width="80" height="14" fill="#f58a1f" stroke="#1b1712" strokeWidth="1.6" />
              <text {...text} x="65" y="39" fontSize="10.5">
                IN JAIL
              </text>
            </g>
          </g>
          <text {...text} x="15" y="35" fontSize="11" transform="rotate(90 15 35)" dy="3.5">
            JUST
          </text>
          <text {...text} x="57" y="90" fontSize="11" letterSpacing="1">
            VISITING
          </text>
        </svg>
      );
    case 'freeParking':
      return (
        <svg className={styles.cornerArt} viewBox="0 0 100 100" aria-hidden>
          <g transform="rotate(135 50 50)">
            <text {...text} x="50" y="27" fontSize="12.5">
              FREE
            </text>
            <RoadsterCar x="22" y="33" width="56" height="31" />
            <text {...text} x="50" y="77" fontSize="12.5">
              PARKING
            </text>
            {v.pot !== null && (
              <text {...text} x="50" y="89" fontSize="8" className={styles.potText}>
                JACKPOT {formatMoney(v.pot)}
              </text>
            )}
          </g>
        </svg>
      );
    default:
      return (
        <svg className={styles.cornerArt} viewBox="0 0 100 100" aria-hidden>
          <g transform="rotate(-135 50 50)">
            <text {...text} x="50" y="25" fontSize="12">
              GO TO
            </text>
            <Policeman x="31" y="29" width="38" height="44" />
            <text {...text} x="50" y="85" fontSize="12">
              JAIL
            </text>
          </g>
        </svg>
      );
  }
}

function describe(v: SpaceVisual): string {
  const parts = [v.space.name];
  if ('price' in v.space) parts.push(v.property?.owner ? `owned by ${v.ownerName ?? 'a player'}` : `${formatMoney(v.space.price)}, unowned`);
  if (v.property?.mortgaged) parts.push('mortgaged');
  const h = v.property?.houses ?? 0;
  if (h === 5) parts.push('hotel');
  else if (h > 0) parts.push(`${h} house${h === 1 ? '' : 's'}`);
  if (v.pot !== null) parts.push(`jackpot ${formatMoney(v.pot)}`);
  return parts.join(', ');
}

export const BoardSpace = memo(function BoardSpace({ v, onSelect }: { v: SpaceVisual; onSelect(index: number): void }) {
  const p = SPACE_PLACEMENTS[v.space.index]!;
  return (
    <button
      type="button"
      className={styles.space}
      data-side={p.side}
      data-corner={p.corner || undefined}
      data-kind={v.space.kind}
      data-mortgaged={v.property?.mortgaged || undefined}
      data-highlight={v.highlight || undefined}
      style={{ gridRow: p.gridRow, gridColumn: p.gridColumn, ['--rot' as string]: `${p.rotation}deg` }}
      onClick={() => onSelect(v.space.index)}
      aria-label={describe(v)}
    >
      <span className={styles.inner}>{p.corner ? <Corner v={v} /> : <Edge v={v} />}</span>
    </button>
  );
});
