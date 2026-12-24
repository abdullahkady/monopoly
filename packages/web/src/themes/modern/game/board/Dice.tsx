import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useReducedMotion } from '../../../../core';
import styles from './Dice.module.css';

/** Pip positions on a 3x3 grid (0-8) for each face. */
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function Die({ value }: { value: number }) {
  const pips = PIPS[value] ?? [];
  return (
    <span className={styles.die} role="img" aria-label={`${value}`}>
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={styles.cell}>
          {pips.includes(i) && <span className={styles.pip} />}
        </span>
      ))}
    </span>
  );
}

/** Two dice; tumble with random faces while `rolling`, keyed by `rollId`. */
export function Dice({
  dice,
  rolling,
  rollId,
  isDouble,
}: {
  dice: [number, number] | null;
  rolling: boolean;
  rollId: number | null;
  isDouble: boolean;
}) {
  const reduced = useReducedMotion();
  const [faces, setFaces] = useState<[number, number]>(dice ?? [5, 2]);

  useEffect(() => {
    if (!rolling || reduced) {
      if (dice) setFaces(dice);
      return;
    }
    const t = setInterval(() => setFaces([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]), 75);
    return () => clearInterval(t);
  }, [rolling, reduced, dice]);

  return (
    <div className={styles.dice} data-double={(!rolling && isDouble) || undefined} aria-live="polite">
      {faces.map((f, i) => (
        <motion.span
          key={`${rollId ?? 'idle'}-${i}`}
          className={styles.wrap}
          initial={reduced || rollId === null ? false : { rotate: i ? 200 : -240, y: -30, scale: 0.6, opacity: 0 }}
          animate={{ rotate: i ? 6 : -8, y: 0, scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 14, delay: i * 0.05 }}
        >
          <Die value={f} />
        </motion.span>
      ))}
    </div>
  );
}
