import { useActions, useGame } from '../../../../core';
import { Button } from '../../ui/Button';
import styles from './ActionBar.module.css';

/** Members without a seat: watch, or claim an open seat. */
export function SpectatorActions({ code }: { code: string }) {
  const g = useGame(code);
  const actions = useActions(code);
  const open = g.vacantSeats.filter((s) => !g.player(s.playerId)?.bankrupt);
  if (!open.length) return <p className={styles.hint}>You're watching this game.</p>;
  return (
    <div className={styles.stack}>
      <p className={styles.hint}>You're watching. Open seats can be taken over:</p>
      <div className={styles.row}>
        {open.map((s) => (
          <Button key={s.playerId} variant="primary" onClick={() => actions.assignSeat(s.playerId, { kind: 'me' })}>
            Play as {s.name}
          </Button>
        ))}
      </div>
    </div>
  );
}
