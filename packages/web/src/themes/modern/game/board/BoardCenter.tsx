import { AnimatePresence, motion } from 'motion/react';
import { formatMoney, useCardReveal, useDice, useEventFeed, useGame } from '../../../../core';
import { Logo } from '../../ui/Logo';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { Dice } from './Dice';
import styles from './BoardCenter.module.css';

export function BoardCenter({ code }: { code: string }) {
  const g = useGame(code);
  const dice = useDice(code);
  const { last } = useCardReveal(code);
  const [latest] = useEventFeed(code, { limit: 1, hide: ['TURN_STARTED'] });
  const game = g.game;
  if (!game) return null;
  const current = g.finished ? g.winner : g.currentPlayer;
  const pot = game.rules.freeParking === 'pot' ? game.freeParkingPot : null;

  return (
    <div className={styles.center}>
      <span className={`${styles.deck} ${styles.chest}`} aria-hidden>
        <span>Community Chest</span>
      </span>
      <span className={`${styles.deck} ${styles.chance}`} aria-hidden>
        <span>Chance</span>
      </span>

      <div className={styles.stack}>
        <div className={styles.logo}>
          <Logo size="md" tilt />
        </div>

        {current && (
          <div className={styles.turn}>
            <TokenAvatar token={current.token} color={current.color} size={22} ring />
            <span>
              <strong>{current.name}</strong>
              {g.finished ? ' wins!' : `'s turn`}
            </span>
          </div>
        )}

        <Dice dice={dice.dice} rolling={dice.rolling} rollId={dice.rollId} isDouble={dice.isDouble} />

        <div className={styles.status} aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            {latest && (
              <motion.p
                key={latest.id}
                className={styles.latest}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
              >
                {latest.text}
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div className={styles.chips}>
          {pot !== null && <span className={styles.pot}>🅿️ Jackpot {formatMoney(pot)}</span>}
          <span className={styles.bank} title="Houses and hotels left in the bank">
            🏠 {game.bank.houses} · 🏨 {game.bank.hotels}
          </span>
        </div>

        {last && (
          <div className={styles.lastCard} data-deck={last.deck}>
            <span className={styles.lastDeck}>{last.deck === 'chance' ? 'Chance' : 'Community Chest'}</span>
            <span className={styles.lastText}>{last.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}
