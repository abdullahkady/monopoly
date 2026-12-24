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

/** An ivory die with black pips. */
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

/** Two dice; thrown onto the board and tumbling (random faces) while `rolling`, keyed by `rollId`. */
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
    const t = setInterval(() => setFaces([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]), 80);
    return () => clearInterval(t);
  }, [rolling, reduced, dice]);

  const thrown = !reduced && rollId !== null;
  return (
    <div
      className={styles.dice}
      data-double={(!rolling && isDouble) || undefined}
      aria-live="polite"
      aria-label={dice ? `Dice: ${dice[0]} and ${dice[1]}${isDouble ? ', doubles' : ''}` : 'Dice'}
    >
      {faces.map((f, i) => (
        <motion.span
          key={`${rollId ?? 'idle'}-${i}`}
          className={styles.wrap}
          initial={thrown ? { x: '160%', y: '-220%', rotate: i ? 300 : -380, scale: 1.25 } : false}
          animate={
            thrown
              ? { x: ['160%', '40%', '0%'], y: ['-220%', '10%', '0%'], rotate: i ? [300, 40, 8] : [-380, -40, -9], scale: [1.25, 1, 1] }
              : { rotate: i ? 8 : -9 }
          }
          transition={{ duration: 0.7, delay: i * 0.06, times: [0, 0.65, 1], ease: 'easeOut' }}
        >
          <Die value={f} />
        </motion.span>
      ))}
      {!rolling && isDouble && <span className={styles.doubles}>Doubles!</span>}
    </div>
  );
}
