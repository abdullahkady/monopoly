import { useEffect, useRef, useState } from 'react';
import { animate, AnimatePresence, motion } from 'motion/react';
import { formatMoney, formatMoneyDelta, useReducedMotion } from '../../../core';
import styles from './AnimatedMoney.module.css';

/** Money that counts to its new value and briefly floats the +/- delta. */
export function AnimatedMoney({ value, className }: { value: number; className?: string }) {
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
      duration: 0.6,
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

  return (
    <span className={[styles.wrap, className].filter(Boolean).join(' ')}>
      <span ref={ref}>{formatMoney(value)}</span>
      <AnimatePresence>
        {delta && (
          <motion.span
            key={delta.id}
            className={styles.delta}
            data-positive={delta.amount > 0 || undefined}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: -14 }}
            exit={{ opacity: 0, y: -22 }}
            transition={{ duration: 0.5 }}
            aria-hidden
          >
            {formatMoneyDelta(delta.amount)}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
