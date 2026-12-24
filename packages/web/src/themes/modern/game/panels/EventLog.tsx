import { AnimatePresence, motion } from 'motion/react';
import { EVENT_ICON_EMOJI, useEventLogModel } from '../../../../core';
import styles from './EventLog.module.css';

export function EventLog({ code }: { code: string }) {
  const lines = useEventLogModel(code);

  return (
    <ol className={styles.log} aria-label="Game log">
      <AnimatePresence initial={false}>
        {lines.map((l) => (
          <motion.li
            key={l.id}
            layout="position"
            className={styles.line}
            data-tone={l.tone}
            data-turn={l.newTurn || undefined}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            style={{ ['--c' as string]: l.color ?? 'var(--border-strong)' }}
          >
            <span className={styles.icon} aria-hidden>
              {EVENT_ICON_EMOJI[l.icon]}
            </span>
            <span className={styles.text}>{l.text}</span>
            {l.showTurnNumber && <span className={styles.turnNo}>T{l.turn}</span>}
          </motion.li>
        ))}
      </AnimatePresence>
    </ol>
  );
}
