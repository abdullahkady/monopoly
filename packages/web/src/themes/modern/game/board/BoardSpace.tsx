import { memo } from 'react';
import {
  BOARD_COLORS,
  formatMoney,
  GROUP_COLORS,
  SPACE_PLACEMENTS,
  spaceShortName,
  type PropertyState,
  type Space,
} from '../../../../core';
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
}

function Buildings({ houses }: { houses: number }) {
  if (houses <= 0) return null;
  if (houses >= 5) return <span className={styles.hotel} aria-label="Hotel" />;
  return (
    <>
      {Array.from({ length: houses }, (_, i) => (
        <span key={i} className={styles.house} />
      ))}
    </>
  );
}

const ICONS: Partial<Record<Space['kind'], string>> = {
  railroad: '🚂',
  chance: '?',
  communityChest: '🧰',
  incomeTax: '◆',
  luxuryTax: '💍',
};

function Label({ space }: { space: Space }) {
  const short = spaceShortName(space.index);
  return (
    <span className={styles.name}>
      <span className={styles.full}>{space.name}</span>
      <span className={styles.short}>{short}</span>
    </span>
  );
}

function Edge({ v }: { v: SpaceVisual }) {
  const { space, property } = v;
  const owned = !!property?.owner;
  const price = 'price' in space ? space.price : null;

  let body;
  if (space.kind === 'street') {
    body = (
      <>
        <span className={styles.band} style={{ background: GROUP_COLORS[space.group] }}>
          <Buildings houses={property?.houses ?? 0} />
        </span>
        <Label space={space} />
      </>
    );
  } else if (space.kind === 'utility') {
    body = (
      <>
        <Label space={space} />
        <span className={styles.icon}>{space.index === 12 ? '💡' : '🚰'}</span>
      </>
    );
  } else if (space.kind === 'chance') {
    body = (
      <>
        <span className={styles.nameOnly}>Chance</span>
        <span className={styles.chance} style={{ color: BOARD_COLORS.chance }}>
          ?
        </span>
      </>
    );
  } else if (space.kind === 'communityChest') {
    body = (
      <>
        <span className={styles.nameOnly}>
          <span className={styles.full}>Community Chest</span>
          <span className={styles.short}>Chest</span>
        </span>
        <span className={styles.icon}>{ICONS.communityChest}</span>
      </>
    );
  } else if (space.kind === 'incomeTax' || space.kind === 'luxuryTax') {
    body = (
      <>
        <Label space={space} />
        <span className={styles.icon}>{ICONS[space.kind]}</span>
        <span className={styles.price}>Pay {formatMoney(space.kind === 'incomeTax' ? v.incomeTax : v.luxuryTax)}</span>
      </>
    );
  } else {
    body = (
      <>
        <Label space={space} />
        <span className={styles.icon}>{ICONS[space.kind]}</span>
      </>
    );
  }

  return (
    <>
      {body}
      {price !== null && !owned && <span className={styles.price}>{formatMoney(price)}</span>}
      {owned && (
        <span className={styles.owner} style={{ background: v.ownerColor ?? undefined }}>
          {property?.mortgaged && <span className={styles.mortgageTag}>M</span>}
        </span>
      )}
    </>
  );
}

function Corner({ v }: { v: SpaceVisual }) {
  switch (v.space.kind) {
    case 'go':
      return (
        <span className={styles.cornerDiag}>
          <span className={styles.goSmall}>Collect $200 salary as you pass</span>
          <span className={styles.go}>GO</span>
          <span className={styles.goArrow} aria-hidden>
            ⟵
          </span>
        </span>
      );
    case 'jail':
      return (
        <span className={styles.jail}>
          <span className={styles.jailCell}>
            <span className={styles.jailBars} aria-hidden />
            <span className={styles.jailText}>In Jail</span>
          </span>
          <span className={styles.justLeft}>Just</span>
          <span className={styles.justBottom}>Visiting</span>
        </span>
      );
    case 'freeParking':
      return (
        <span className={styles.cornerDiag}>
          <span className={styles.cornerTitle}>Free</span>
          <span className={styles.cornerIcon}>🚗</span>
          <span className={styles.cornerTitle}>Parking</span>
          {v.pot !== null && <span className={styles.pot}>{formatMoney(v.pot)}</span>}
        </span>
      );
    default:
      return (
        <span className={styles.cornerDiag}>
          <span className={styles.cornerTitle}>Go to</span>
          <span className={styles.cornerIcon}>👮</span>
          <span className={styles.cornerTitle}>Jail</span>
        </span>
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
