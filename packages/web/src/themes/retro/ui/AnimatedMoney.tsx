import { useEffect, useRef, useState } from 'react';
import { animate, AnimatePresence, motion } from 'motion/react';
import { formatMoney, formatMoneyDelta, useReducedMotion } from '../../../core';
import { Banknote, DENOMINATIONS } from './Banknotes';
import styles from './AnimatedMoney.module.css';

function noteFor(amount: number) {
  const abs = Math.abs(amount);
  return DENOMINATIONS.find((d) => d <= abs) ?? 1;
}

/** Money that counts to its new value; a bank note flies in (gain) or out (payment) with the delta. */
export function AnimatedMoney({ value, className, flyingNote = true }: { value: number; className?: string; flyingNote?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  const reduced = useReducedMotion();
  const [delta, setDelta] = useState<{ id: number; amount: number } | null>(null);

  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (from === value) return;
    setDelta({ id: Date.now(), amount: value - from });
    const t = setTimeout(() => setDelta(null), 1600);
    if (reduced || !ref.current) {
      if (ref.current) ref.current.textContent = formatMoney(value);
      return () => clearTimeout(t);
    }
    const controls = animate(from, value, {
      duration: 0.7,
      ease: 'easeOut',
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = formatMoney(v);
      },
    });
    return () => {
      controls.stop();
      clearTimeout(t);
    };
  }, [value, reduced]);

  const gain = (delta?.amount ?? 0) > 0;
  return (
    <span className={[styles.wrap, className].filter(Boolean).join(' ')}>
      <span ref={ref}>{formatMoney(value)}</span>
      <AnimatePresence>
        {delta && (
          <motion.span
            key={delta.id}
            className={styles.delta}
            data-positive={gain || undefined}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: -16 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ duration: 0.5 }}
            aria-hidden
          >
            {formatMoneyDelta(delta.amount)}
          </motion.span>
        )}
        {delta && flyingNote && !reduced && (
          <motion.span
            key={`n${delta.id}`}
            className={styles.flyer}
            initial={gain ? { x: -70, y: -34, rotate: -25, opacity: 0, scale: 1.4 } : { x: 0, y: 0, rotate: 0, opacity: 1, scale: 1 }}
            animate={gain ? { x: 0, y: 0, rotate: 4, opacity: [0, 1, 1, 0], scale: 1 } : { x: 70, y: -40, rotate: 30, opacity: [1, 1, 0], scale: 1.3 }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            aria-hidden
          >
            <Banknote note={noteFor(delta.amount)} size="sm" />
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
