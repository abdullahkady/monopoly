import { formatMoney, useSpaceSheetModel } from '../../../../core';
import { Sheet } from '../../ui/Sheet';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { PropertyActions } from './PropertyActions';
import { TitleDeed } from './TitleDeed';
import styles from './dialogs.module.css';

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
