import {
  BOARD,
  currentRent,
  formatMoney,
  groupSpaces,
  isOwnable,
  ownsFullGroup,
  useGame,
  useLegal,
  utilityMultiplier,
  type Space,
} from '../../../../core';
import type { ComponentType } from 'react';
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

function describeSpace(kind: string, rules: { goSalary: number; incomeTaxAmount: number; luxuryTaxAmount: number; jailFine: number; freeParking: string }): string {
  switch (kind) {
    case 'go':
      return `Collect ${formatMoney(rules.goSalary)} salary every time you pass GO.`;
    case 'jail':
      return `Just visiting — or stuck inside. Get out by rolling doubles, paying ${formatMoney(rules.jailFine)}, or using a Get Out of Jail Free card.`;
    case 'freeParking':
      return rules.freeParking === 'pot' ? 'House rule: collect the jackpot of taxes and fees!' : 'A free resting place. Nothing happens here.';
    case 'goToJail':
      return 'Go directly to Jail. Do not pass GO, do not collect salary.';
    case 'chance':
      return 'Draw a Chance card and follow its instructions.';
    case 'communityChest':
      return 'Draw a Community Chest card and follow its instructions.';
    case 'incomeTax':
      return `Pay ${formatMoney(rules.incomeTaxAmount)} to the bank.`;
    case 'luxuryTax':
      return `Pay ${formatMoney(rules.luxuryTaxAmount)} to the bank.`;
    default:
      return '';
  }
}

export function SpaceSheet({ code, index, onClose }: { code: string; index: number | null; onClose(): void }) {
  const g = useGame(code);
  const legal = useLegal(code, g.controlledSeat?.playerId);
  const game = g.game;
  const space = index === null ? null : BOARD[index];
  const open = index !== null && !!space && !!game;

  let body = null;
  if (open && space && game) {
    const property = game.properties[space.index] ?? null;
    const owner = g.player(property?.owner);
    const here = g.players.filter((p) => !p.bankrupt && p.position === space.index);
    if (isOwnable(space)) {
      const countOwned = (key: 'railroad' | 'utility') => groupSpaces(key).filter((i) => game.properties[i]?.owner === owner?.id).length;
      const rent = currentRent(game, space.index);
      const mult = utilityMultiplier(game, space.index);
      body = (
        <>
          <TitleDeed
            space={space}
            property={property}
            ownerRailroads={space.kind === 'railroad' && owner ? countOwned('railroad') : 0}
            ownerUtilities={space.kind === 'utility' && owner ? countOwned('utility') : 0}
            fullGroup={space.kind === 'street' && !!owner && ownsFullGroup(game, owner.id, space.group)}
            doubleRent={game.rules.doubleRentOnUnimprovedMonopoly}
          />
          <div className={styles.status}>
            {owner ? (
              <div className={styles.statusRow}>
                <TokenAvatar token={owner.token} color={owner.color} size={26} />
                <span>
                  Owned by <strong>{owner.name}</strong>
                </span>
                <span className={styles.statusValue}>
                  {property?.mortgaged ? 'No rent (mortgaged)' : mult ? `Rent ${mult}× dice` : rent !== null ? `Rent ${formatMoney(rent)}` : ''}
                </span>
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
          <SpaceArt kind={space.kind} />
          <p>{describeSpace(space.kind, game.rules)}</p>
          {space.kind === 'freeParking' && game.rules.freeParking === 'pot' && (
            <p className={styles.pot}>Jackpot: {formatMoney(game.freeParkingPot)}</p>
          )}
        </div>
      );
    }
    if (here.length) {
      body = (
        <>
          {body}
          <div className={styles.here}>
            <span>Here now:</span>
            {here.map((p) => (
              <span key={p.id} className={styles.herePlayer}>
                <TokenAvatar token={p.token} color={p.color} size={22} />
                {p.name}
                {space.index === 10 && (p.inJail ? ' (in jail)' : ' (visiting)')}
              </span>
            ))}
          </div>
        </>
      );
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={space && !isOwnable(space) ? space.name : undefined} size="sm">
      {body}
    </Sheet>
  );
}
