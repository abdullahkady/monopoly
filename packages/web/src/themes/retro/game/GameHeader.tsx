import { useGameHeaderModel } from '../../../core';
import { IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Logo } from '../ui/Logo';
import styles from './GameHeader.module.css';

export function GameHeader({ code }: { code: string }) {
  const m = useGameHeaderModel(code);
  if (!m.ready) return null;

  return (
    <header className={styles.header}>
      <IconButton icon="chevronLeft" label="Home" onClick={m.goHome} size="sm" />
      <Logo size="xs" className={styles.logo} />
      <div className={styles.titles}>
        <span className={styles.name}>{m.roomName}</span>
        <span className={styles.meta}>
          <span className={styles.code}>{m.roomCode}</span> ·{' '}
          <span data-testid="turn-number" data-turn={m.turnNumber}>
            Turn {m.turnNumber}
          </span>
        </span>
      </div>

      {m.timeLeft && (
        <span className={styles.chip} data-warn={m.timeLeft.low || undefined} title="Time left in the game">
          <Icon name="clock" size={14} />
          {m.timeLeft.text}
        </span>
      )}

      {m.trades && (
        <IconButton icon="trade" label={m.trades.label} badge={m.trades.incoming} size="sm" variant="secondary" onClick={m.openTrades} />
      )}
      {m.canPause && <IconButton icon="pause" label="Pause game" size="sm" variant="secondary" onClick={m.pause} />}
      <IconButton icon="more" label="Menu" size="sm" variant="secondary" onClick={m.openMenu} />
    </header>
  );
}
