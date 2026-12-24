import {
  formatMoney,
  GROUP_COLORS,
  RAILROAD_RENTS,
  readableTextColor,
  UTILITY_MULTIPLIERS,
  type OwnableSpace,
  type PropertyState,
} from '../../../../core';
import styles from './TitleDeed.module.css';

/** Classic title-deed card with the full rent table. `activeRow` highlights the rent that applies now. */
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
  if (space.kind === 'street') {
    const color = GROUP_COLORS[space.group];
    const h = property?.houses ?? 0;
    const rows: [string, number][] = [
      ['Rent', space.rent[0]],
      ['With 1 house', space.rent[1]],
      ['With 2 houses', space.rent[2]],
      ['With 3 houses', space.rent[3]],
      ['With 4 houses', space.rent[4]],
      ['With hotel', space.rent[5]],
    ];
    return (
      <div className={styles.deed} data-mortgaged={property?.mortgaged || undefined}>
        <div className={styles.band} style={{ background: color, color: readableTextColor(color) }}>
          <span className={styles.kicker}>Title deed</span>
          <span className={styles.title}>{space.name}</span>
        </div>
        <table className={styles.table}>
          <tbody>
            {rows.map(([label, value], i) => (
              <tr key={label} data-active={(owned && i === h) || undefined}>
                <th scope="row">{label}</th>
                <td>
                  {formatMoney(value)}
                  {i === 0 && owned && h === 0 && fullGroup && doubleRent && <span className={styles.double}> ×2</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {doubleRent && <p className={styles.note}>Rent is doubled on unimproved lots when one player owns the whole colour group.</p>}
        <dl className={styles.costs}>
          <div>
            <dt>Houses cost</dt>
            <dd>{formatMoney(space.houseCost)} each</dd>
          </div>
          <div>
            <dt>Hotels</dt>
            <dd>{formatMoney(space.houseCost)} + 4 houses</dd>
          </div>
          <div>
            <dt>Mortgage value</dt>
            <dd>{formatMoney(space.mortgage)}</dd>
          </div>
        </dl>
        {property?.mortgaged && <div className={styles.stamp}>Mortgaged</div>}
      </div>
    );
  }

  const isRail = space.kind === 'railroad';
  return (
    <div className={styles.deed} data-mortgaged={property?.mortgaged || undefined}>
      <div className={styles.iconHead}>
        <span className={styles.bigIcon}>{isRail ? '🚂' : space.index === 12 ? '💡' : '🚰'}</span>
        <span className={styles.title}>{space.name}</span>
      </div>
      {isRail ? (
        <table className={styles.table}>
          <tbody>
            {RAILROAD_RENTS.map((rent, i) => (
              <tr key={i} data-active={(owned && ownerRailroads === i + 1) || undefined}>
                <th scope="row">{i === 0 ? 'Rent' : `If ${i + 1} railroads are owned`}</th>
                <td>{formatMoney(rent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table className={styles.table}>
          <tbody>
            {UTILITY_MULTIPLIERS.map((m, i) => (
              <tr key={i} data-active={(owned && ownerUtilities === i + 1) || undefined}>
                <th scope="row">{i === 0 ? 'One utility owned' : 'Both utilities owned'}</th>
                <td>{m}× dice roll</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <dl className={styles.costs}>
        <div>
          <dt>Price</dt>
          <dd>{formatMoney(space.price)}</dd>
        </div>
        <div>
          <dt>Mortgage value</dt>
          <dd>{formatMoney(space.mortgage)}</dd>
        </div>
      </dl>
      {property?.mortgaged && <div className={styles.stamp}>Mortgaged</div>}
    </div>
  );
}
