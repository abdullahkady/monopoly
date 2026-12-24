import { motion } from 'motion/react';
import { spaceUnit, tokenEmoji, tokenPoint, useAnimatedPositions, useGame, type PlayerId } from '../../../../core';
import styles from './TokenLayer.module.css';

const TOKEN_SIZE = spaceUnit() * 0.58;

export function TokenLayer({ code }: { code: string }) {
  const g = useGame(code);
  const { positions, moving } = useAnimatedPositions(code);
  const players = g.players.filter((p) => !p.bankrupt);
  const current = g.currentPlayer?.id;

  // Slot tokens that share a space (jail inmates and visitors are separate groups).
  const groups = new Map<string, PlayerId[]>();
  for (const p of players) {
    const pos = positions[p.id] ?? p.position;
    const key = `${pos}:${pos === 10 && p.inJail && moving !== p.id ? 'in' : 'out'}`;
    groups.set(key, [...(groups.get(key) ?? []), p.id]);
  }

  return (
    <div className={styles.layer} aria-hidden>
      {players.map((p) => {
        const pos = positions[p.id] ?? p.position;
        const inJail = pos === 10 && p.inJail && moving !== p.id;
        const group = groups.get(`${pos}:${inJail ? 'in' : 'out'}`) ?? [p.id];
        const pt = tokenPoint(pos, group.indexOf(p.id), group.length, { inJail });
        const isMoving = moving === p.id;
        return (
          <motion.div
            key={p.id}
            className={styles.token}
            data-player-id={p.id}
            data-position={p.position}
            data-current={p.id === current || undefined}
            data-moving={isMoving || undefined}
            style={{ width: `${TOKEN_SIZE}%`, height: `${TOKEN_SIZE}%`, ['--c' as string]: p.color }}
            initial={false}
            animate={{ left: `${pt.x}%`, top: `${pt.y}%`, scale: isMoving ? 1.22 : 1 }}
            transition={{
              left: { type: 'spring', stiffness: 520, damping: 34, mass: 0.7 },
              top: { type: 'spring', stiffness: 520, damping: 34, mass: 0.7 },
              scale: { duration: 0.2 },
            }}
          >
            <span className={styles.emoji}>{tokenEmoji(p.token)}</span>
          </motion.div>
        );
      })}
    </div>
  );
}
