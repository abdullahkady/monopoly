import { formatDuration, useActions, useAppNavigation, useGame, useRoom, useRoomTimers } from '../../../core';
import { IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Logo } from '../ui/Logo';
import { useGameUi } from './GameUi';
import styles from './GameHeader.module.css';

export function GameHeader({ code }: { code: string }) {
  const { room, isHost } = useRoom(code);
  const g = useGame(code);
  const timers = useRoomTimers(code);
  const actions = useActions(code);
  const nav = useAppNavigation();
  const ui = useGameUi();
  if (!room || !g.game) return null;

  const mine = new Set(g.myPlayerIds);
  const incoming = g.game.trades.filter((t) => t.status === 'open' && mine.has(t.to)).length;
  const outgoing = g.game.trades.filter((t) => t.status === 'open' && mine.has(t.from)).length;
  const canPause = !g.finished && !g.paused && (isHost || g.mySeats.length > 0);
  const low = timers.timeLimit.active && timers.timeLimit.remainingMs < 5 * 60_000;

  return (
    <header className={styles.header}>
      <IconButton icon="chevronLeft" label="Home" onClick={nav.goHome} size="sm" />
      <Logo size="xs" className={styles.logo} />
      <div className={styles.titles}>
        <span className={styles.name}>{room.name}</span>
        <span className={styles.meta}>
          <span className={styles.code}>{room.code}</span> ·{' '}
          <span data-testid="turn-number" data-turn={g.game.turnNumber}>
            Turn {g.game.turnNumber}
          </span>
        </span>
      </div>

      {timers.timeLimit.active && (
        <span className={styles.chip} data-warn={low || undefined} title="Time left in the game">
          <Icon name="clock" size={14} />
          {formatDuration(timers.timeLimit.remainingMs)}
        </span>
      )}

      {(incoming > 0 || outgoing > 0) && (
        <IconButton
          icon="trade"
          label={`Trades (${incoming} incoming)`}
          badge={incoming}
          size="sm"
          variant="secondary"
          onClick={() => ui.open({ kind: 'trades' })}
        />
      )}
      {canPause && <IconButton icon="pause" label="Pause game" size="sm" variant="secondary" onClick={actions.pause} />}
      <IconButton icon="more" label="Menu" size="sm" variant="secondary" onClick={() => ui.open({ kind: 'menu' })} />
    </header>
  );
}
