import { AnimatePresence, motion } from 'motion/react';
import { useEventFeed, useGame, type EventIcon } from '../../../../core';
import styles from './EventLog.module.css';

const ICONS: Record<EventIcon, string> = {
  start: '🏁',
  turn: '➡️',
  dice: '🎲',
  move: '👣',
  money: '💵',
  property: '🏠',
  card: '🃏',
  jail: '🚔',
  auction: '🔨',
  build: '🏗️',
  mortgage: '🏦',
  trade: '🤝',
  debt: '⚠️',
  bankrupt: '💥',
  trophy: '🏆',
};

export function EventLog({ code }: { code: string }) {
  const lines = useEventFeed(code, { limit: 120 });
  const g = useGame(code);
  const colorOf = (id: string | undefined) => g.player(id)?.color;

  return (
    <ol className={styles.log} aria-label="Game log">
      <AnimatePresence initial={false}>
        {lines.map((l, i) => {
          const newTurn = l.type === 'TURN_STARTED';
          return (
            <motion.li
              key={l.id}
              layout="position"
              className={styles.line}
              data-tone={l.tone}
              data-turn={newTurn || undefined}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              style={{ ['--c' as string]: colorOf(l.players[0]) ?? 'var(--border-strong)' }}
            >
              <span className={styles.icon} aria-hidden>
                {ICONS[l.icon]}
              </span>
              <span className={styles.text}>{l.text}</span>
              {newTurn && i > 0 && <span className={styles.turnNo}>T{l.turn}</span>}
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ol>
  );
}
