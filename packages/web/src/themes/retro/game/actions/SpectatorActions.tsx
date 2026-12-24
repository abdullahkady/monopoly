import { useSpectatorModel, type SeatTakeover } from '../../../../core';
import { TakeSeatButton } from './TakeSeatButton';
import styles from './ActionBar.module.css';

function TakeoverButtons({ code, takeovers }: { code: string; takeovers: SeatTakeover[] }) {
  return (
    <div className={styles.takeovers} data-testid="seat-takeovers">
      {takeovers.map((t) => (
        <TakeSeatButton
          key={t.seat.playerId}
          code={code}
          takeover={t}
          variant={t.reason === 'bot' ? 'soft' : 'primary'}
          size={t.reason === 'reclaim' ? 'lg' : 'md'}
          icon={t.reason === 'reclaim' ? 'play' : undefined}
          hint={t.reason === 'reclaim' ? t.seat.name : undefined}
        />
      ))}
    </div>
  );
}

/** Members without a seat: watch, take their own seat back, or take over an open, offline or bot seat. */
export function SpectatorActions({ code }: { code: string }) {
  const { hint, takeovers } = useSpectatorModel(code);
  if (!takeovers.length) return <p className={styles.hint}>{hint}</p>;
  return (
    <div className={styles.stack}>
      <p className={styles.hint}>{hint}</p>
      <TakeoverButtons code={code} takeovers={takeovers} />
    </div>
  );
}

/** Players who still hold a seat but lost another one (hot-seat): offer it back. */
export function ReclaimActions({ code }: { code: string }) {
  const { reclaims } = useSpectatorModel(code);
  if (!reclaims.length) return null;
  return <TakeoverButtons code={code} takeovers={reclaims} />;
}
