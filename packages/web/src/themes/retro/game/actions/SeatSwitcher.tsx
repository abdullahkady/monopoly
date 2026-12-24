import { tokenEmoji, useGame } from '../../../../core';
import styles from './ActionBar.module.css';

/** Hot-seat: choose which of this device's players manages / trades when nothing is blocking on them. */
export function SeatSwitcher({ code }: { code: string }) {
  const g = useGame(code);
  const seats = g.mySeats.filter((s) => !g.player(s.playerId)?.bankrupt);
  if (seats.length < 2) return null;
  return (
    <label className={styles.switcher} title="Act as">
      <span className={styles.srOnly}>Act as</span>
      <select
        value={g.controlledSeat?.playerId ?? ''}
        onChange={(e) => g.setViewAs(e.target.value)}
        disabled={g.isMyTurn && g.playersToAct.filter((p) => g.myPlayerIds.includes(p)).length < 2}
      >
        {seats.map((s) => (
          <option key={s.playerId} value={s.playerId}>
            {tokenEmoji(s.token)} {s.name}
          </option>
        ))}
      </select>
    </label>
  );
}
