import type { ReactNode } from 'react';
import {
  formatMoney,
  GROUP_COLORS,
  RAILROAD_RENTS,
  readableTextColor,
  UTILITY_MULTIPLIERS,
  type OwnableSpace,
  type PropertyState,
} from '../../../../core';
import { Faucet, LightBulb, Locomotive } from '../board/art';
import styles from './TitleDeed.module.css';

/** Deed-style money: "$1,400." */
const m = (n: number) => `${formatMoney(n)}.`;

function Row({ label, value, active, first }: { label: ReactNode; value: ReactNode; active?: boolean; first?: boolean }) {
  return (
    <tr data-active={active || undefined} data-first={first || undefined}>
      <th scope="row">{label}</th>
      <td>{value}</td>
    </tr>
  );
}

/** Title deed card as printed in the box. `activeRow` highlights the rent that applies now. */
export function TitleDeed({
  space,
  property,
  ownerRailroads = 0,
  ownerUtilities = 0,
  fullGroup = false,
  doubleRent = true,
}: {
  space: OwnableSpace;
  property: PropertyState | null;
  ownerRailroads?: number;
  ownerUtilities?: number;
  fullGroup?: boolean;
  doubleRent?: boolean;
}) {
  const owned = !!property?.owner;
  const stamp = property?.mortgaged && (
    <div className={styles.stamp} aria-label="Mortgaged">
      <span>Mortgaged</span>
      <small>for {m(space.mortgage)}</small>
    </div>
  );

  if (space.kind === 'street') {
    const color = GROUP_COLORS[space.group];
    const h = property?.houses ?? 0;
    const doubled = owned && h === 0 && fullGroup && doubleRent;
    return (
      <article className={styles.deed} data-mortgaged={property?.mortgaged || undefined} aria-label={`Title deed: ${space.name}`}>
        <div className={styles.inner}>
          <header className={styles.band} style={{ background: color, color: readableTextColor(color) }}>
            <span className={styles.kicker}>Title Deed</span>
            <span className={styles.title}>{space.name}</span>
          </header>
          <p className={styles.rentLine} data-active={(owned && h === 0) || undefined}>
            Rent {m(space.rent[0])}
            {doubled && <span className={styles.double}> ×2 = {m(space.rent[0] * 2)}</span>}
          </p>
          <table className={styles.table}>
            <tbody>
              <Row label="With 1 House" value={m(space.rent[1])} active={owned && h === 1} first />
              <Row label="With 2 Houses" value={m(space.rent[2])} active={owned && h === 2} />
              <Row label="With 3 Houses" value={m(space.rent[3])} active={owned && h === 3} />
              <Row label="With 4 Houses" value={m(space.rent[4])} active={owned && h === 4} />
            </tbody>
          </table>
          <p className={styles.hotelLine} data-active={(owned && h === 5) || undefined}>
            With HOTEL {m(space.rent[5])}
          </p>
          <p className={styles.center}>Mortgage Value {m(space.mortgage)}</p>
          <p className={styles.center}>Houses cost {m(space.houseCost)} each</p>
          <p className={styles.center}>Hotels, {m(space.houseCost)} plus 4 houses</p>
          {doubleRent && (
            <p className={styles.small}>
              If a player owns ALL the Lots of any Color-Group, the rent is Doubled on Unimproved Lots in that group.
            </p>
          )}
        </div>
        {stamp}
      </article>
    );
  }

  if (space.kind === 'railroad') {
    return (
      <article className={styles.deed} data-mortgaged={property?.mortgaged || undefined} aria-label={`Title deed: ${space.name}`}>
        <div className={styles.inner}>
          <header className={styles.iconHead}>
            <Locomotive className={styles.headArt} data-art="rail" />
            <span className={styles.title}>{space.name}</span>
          </header>
          <table className={styles.table}>
            <tbody>
              {RAILROAD_RENTS.map((rent, i) => (
                <Row
                  key={i}
                  label={i === 0 ? 'Rent' : i === 1 ? "If 2 R.R.'s are owned" : `If ${i + 1}  ″  ″  ″`}
                  value={m(rent)}
                  active={owned && ownerRailroads === i + 1}
                  first={i === 0}
                />
              ))}
            </tbody>
          </table>
          <p className={styles.center}>Mortgage Value {m(space.mortgage)}</p>
        </div>
        {stamp}
      </article>
    );
  }

  const electric = space.index === 12;
  return (
    <article className={styles.deed} data-mortgaged={property?.mortgaged || undefined} aria-label={`Title deed: ${space.name}`}>
      <div className={styles.inner}>
        <header className={styles.iconHead}>
          {electric ? <LightBulb className={styles.headArt} data-art="bulb" /> : <Faucet className={styles.headArt} data-art="tap" />}
          <span className={styles.title}>{space.name}</span>
        </header>
        <p className={styles.prose} data-active={(owned && ownerUtilities === 1) || undefined}>
          If one “Utility” is owned, rent is {UTILITY_MULTIPLIERS[0]} times amount shown on dice.
        </p>
        <p className={styles.prose} data-active={(owned && ownerUtilities === 2) || undefined}>
          If both “Utilities” are owned, rent is {UTILITY_MULTIPLIERS[1]} times amount shown on dice.
        </p>
        <p className={styles.center}>Mortgage Value {m(space.mortgage)}</p>
      </div>
      {stamp}
    </article>
  );
}
