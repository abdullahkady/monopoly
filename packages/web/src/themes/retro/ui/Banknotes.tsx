import type { CSSProperties } from 'react';
import { formatMoney } from '../../../core';
import styles from './Banknotes.module.css';

/** Classic bank-note denominations and their paper colours. */
export const DENOMINATIONS = [500, 100, 50, 20, 10, 5, 1] as const;
export type Denomination = (typeof DENOMINATIONS)[number];

/** Greedy breakdown of a cash amount into bank notes, largest first (count 0 omitted). */
export function breakdown(cash: number): { note: Denomination; count: number }[] {
  let rest = Math.max(0, Math.floor(cash));
  const out: { note: Denomination; count: number }[] = [];
  for (const note of DENOMINATIONS) {
    const count = Math.floor(rest / note);
    rest -= count * note;
    if (count) out.push({ note, count });
  }
  return out;
}

/** One paper bill. */
export function Banknote({ note, size = 'sm', className, style }: { note: Denomination; size?: 'xs' | 'sm' | 'md' | 'lg'; className?: string; style?: CSSProperties }) {
  return (
    <span className={[styles.note, styles[size], className].filter(Boolean).join(' ')} data-note={note} style={style} aria-hidden>
      <span className={styles.corner}>{note}</span>
      <span className={styles.value}>{note}</span>
      <span className={styles.corner}>{note}</span>
    </span>
  );
}

/** A small fanned stack of the bills that make up `cash` (one per denomination held). */
export function CashFan({ cash, max = 7 }: { cash: number; max?: number }) {
  const parts = breakdown(cash).slice(0, max);
  const label = parts.length ? parts.map((p) => `${p.count} × ${formatMoney(p.note)}`).join(', ') : 'No cash';
  return (
    <span className={styles.fan} title={label} role="img" aria-label={`Bank notes: ${label}`}>
      {parts.length === 0 ? (
        <span className={styles.empty} />
      ) : (
        parts
          .slice()
          .reverse()
          .map((p, i, all) => (
            <Banknote
              key={p.note}
              note={p.note}
              size="xs"
              className={styles.fanned}
              style={{ ['--r' as string]: `${(i - (all.length - 1) / 2) * 9}deg`, ['--i' as string]: i }}
            />
          ))
      )}
    </span>
  );
}

/** Denomination chips with counts ("$500 ×2"), for the money tray in the manage sheet. */
export function CashTray({ cash }: { cash: number }) {
  const parts = breakdown(cash);
  if (!parts.length) return <p className={styles.trayEmpty}>No cash left.</p>;
  return (
    <ul className={styles.tray} aria-label="Bank notes">
      {parts.map((p) => (
        <li key={p.note} className={styles.trayItem}>
          <span className={styles.trayStack}>
            {Array.from({ length: Math.min(p.count, 4) }, (_, i) => (
              <Banknote key={i} note={p.note} size="sm" className={styles.stacked} style={{ ['--i' as string]: i }} />
            ))}
          </span>
          <span className={styles.trayCount}>×{p.count}</span>
        </li>
      ))}
    </ul>
  );
}
