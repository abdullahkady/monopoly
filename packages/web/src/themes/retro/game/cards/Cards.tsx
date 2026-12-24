import type { DeckId, Player } from '../../../../core';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { ChanceMark, TreasureChest } from '../board/art';
import styles from './Cards.module.css';

export const DECK_NAMES: Record<DeckId, string> = { chance: 'Chance', communityChest: 'Community Chest' };

/** Back of a Chance (orange, big "?") or Community Chest (yellow, blue chest) card. */
export function CardBack({ deck, className }: { deck: DeckId; className?: string }) {
  const chance = deck === 'chance';
  return (
    <span className={[styles.card, styles.back, className].filter(Boolean).join(' ')} data-deck={deck}>
      <span className={styles.frame}>
        {chance ? (
          <>
            <ChanceMark className={styles.backMark} color="#d2232a" />
            <span className={styles.backTitle}>Chance</span>
            <ChanceMark className={styles.backMark} color="#fffaeb" />
          </>
        ) : (
          <>
            <TreasureChest className={styles.backChest} />
            <span className={styles.backTitle} data-two-line>
              Community
              <br />
              Chest
            </span>
          </>
        )}
      </span>
    </span>
  );
}

/** Face of a drawn card with its instruction text. */
export function CardFront({ deck, text, player, className }: { deck: DeckId; text: string; player?: Player | null; className?: string }) {
  const chance = deck === 'chance';
  return (
    <span className={[styles.card, styles.front, className].filter(Boolean).join(' ')} data-deck={deck}>
      <span className={styles.frame}>
        <span className={styles.head}>
          {chance ? <ChanceMark className={styles.headMark} color="#d2232a" /> : <TreasureChest className={styles.headChest} />}
          <span className={styles.headTitle}>{DECK_NAMES[deck]}</span>
          {chance && <ChanceMark className={styles.headMark} color="#d2232a" />}
        </span>
        <span className={styles.text}>{text}</span>
        {player && (
          <span className={styles.player}>
            <TokenAvatar token={player.token} color={player.color} size={20} />
            {player.name}
          </span>
        )}
      </span>
    </span>
  );
}
