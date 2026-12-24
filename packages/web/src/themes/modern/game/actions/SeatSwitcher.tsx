import { tokenEmoji, useSeatSwitcher } from '../../../../core';
import styles from './ActionBar.module.css';

/** Hot-seat: choose which of this device's players manages / trades when nothing is blocking on them. */
export function SeatSwitcher({ code }: { code: string }) {
  const m = useSeatSwitcher(code);
  if (!m) return null;
  return (
    <label className={styles.switcher} title="Act as">
      <span className={styles.srOnly}>Act as</span>
      <select value={m.value} onChange={(e) => m.select(e.target.value)} disabled={m.disabled}>
        {m.seats.map((s) => (
          <option key={s.playerId} value={s.playerId}>
            {tokenEmoji(s.token)} {s.name}
          </option>
        ))}
      </select>
    </label>
  );
}
