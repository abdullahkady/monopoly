import type { ComponentType } from 'react';
import { formatMoney, useSpaceSheetModel, type Space } from '../../../../core';
import { ChanceMark, DiamondRing, GoArrow, JailBars, Policeman, RoadsterCar, TaxDiamond, TreasureChest } from '../board/art';
import { Sheet } from '../../ui/Sheet';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { PropertyActions } from './PropertyActions';
import { TitleDeed } from './TitleDeed';
import styles from './dialogs.module.css';

const ART: Partial<Record<Space['kind'], ComponentType<{ className?: string }>>> = {
  go: GoArrow,
  jail: JailBars,
  freeParking: RoadsterCar,
  goToJail: Policeman,
  chance: ChanceMark,
  communityChest: TreasureChest,
  incomeTax: TaxDiamond,
  luxuryTax: DiamondRing,
};

function SpaceArt({ kind }: { kind: Space['kind'] }) {
  const Art = ART[kind];
  if (!Art) return null;
  return (
    <span className={styles.spaceArt} aria-hidden>
      <Art className={styles.spaceArtImg} />
    </span>
  );
}

export function SpaceSheet({ code, index, onClose }: { code: string; index: number | null; onClose(): void }) {
  const m = useSpaceSheetModel(code, index);
  const { game, legal, ownable } = m;

  let body = null;
  if (m.open && game) {
    if (ownable) {
      const { space, property, owner } = ownable;
      body = (
        <>
          <TitleDeed space={space} property={property} {...ownable.deed} />
          <div className={styles.status}>
            {owner ? (
              <div className={styles.statusRow}>
                <TokenAvatar token={owner.token} color={owner.color} size={26} />
                <span>
                  Owned by <strong>{owner.name}</strong>
                </span>
                <span className={styles.statusValue}>{ownable.rent}</span>
              </div>
            ) : (
              <div className={styles.statusRow}>
                <span>For sale by the bank</span>
                <span className={styles.statusValue}>{formatMoney(space.price)}</span>
              </div>
            )}
          </div>
          {legal && <PropertyActions code={code} game={game} legal={legal} index={space.index} />}
        </>
      );
    } else {
      body = (
        <div className={styles.spaceInfo}>
          {m.space && <SpaceArt kind={m.space.kind} />}
          <p>{m.description}</p>
          {m.jackpot !== null && <p className={styles.pot}>Jackpot: {formatMoney(m.jackpot)}</p>}
        </div>
      );
    }
    if (m.here.length) {
      body = (
        <>
          {body}
          <div className={styles.here}>
            <span>Here now:</span>
            {m.here.map(({ player: p, note }) => (
              <span key={p.id} className={styles.herePlayer}>
                <TokenAvatar token={p.token} color={p.color} size={22} />
                {p.name}
                {note}
              </span>
            ))}
          </div>
        </>
      );
    }
  }

  return (
    <Sheet open={m.open} onClose={onClose} title={m.title} size="sm">
      {body}
    </Sheet>
  );
}
