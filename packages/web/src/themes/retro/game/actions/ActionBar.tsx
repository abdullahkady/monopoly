import { AnimatePresence, motion } from 'motion/react';
import { formatMoney, spaceName, useGame, useLegal, useRoomTimers } from '../../../../core';
import { Button } from '../../ui/Button';
import { Spinner } from '../../ui/controls';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { useGameUi } from '../GameUi';
import { SeatSwitcher } from './SeatSwitcher';
import { SpectatorActions } from './SpectatorActions';
import { ManageTradeRow, TurnActions } from './TurnActions';
import styles from './ActionBar.module.css';

export function ActionBar({ code }: { code: string }) {
  const g = useGame(code);
  const actor = g.controlledSeat;
  const legal = useLegal(code, actor?.playerId);
  const timers = useRoomTimers(code);
  const ui = useGameUi();
  const game = g.game;
  if (!game) return null;

  const actorPlayer = g.controlledPlayer;
  const waiting = g.waitingOn[0] ? g.player(g.waitingOn[0].playerId) : null;
  const waitingSeat = g.waitingOn[0] ?? null;

  let title: string;
  let subtitle: string | null = null;
  let who = actorPlayer;
  if (g.finished) {
    title = g.winner ? `${g.winner.name} wins!` : 'Game over';
    who = g.winner;
  } else if (g.paused) {
    title = 'Game paused';
  } else if (g.isMyTurn && actorPlayer) {
    if (game.phase === 'auction') title = g.isHotSeat ? `${actorPlayer.name} to bid` : 'Your bid';
    else title = g.isHotSeat ? `${actorPlayer.name}'s turn` : 'Your turn';
  } else if (waiting) {
    who = waiting;
    const bot = waitingSeat?.controller.kind === 'bot';
    title = bot ? `${waiting.name} is thinking…` : `Waiting for ${waiting.name}…`;
    if (g.currentPlayer && g.currentPlayer.id !== waiting.id) subtitle = `${g.currentPlayer.name}'s turn`;
    if (waitingSeat && !waitingSeat.connected) subtitle = 'Disconnected';
    else if (waitingSeat?.controller.kind === 'vacant') subtitle = 'Seat is open — anyone can take it';
  } else {
    title = 'Watching';
  }

  const key = `${g.activeSeat?.playerId ?? 'none'}-${game.phase}-${g.finished}`;

  return (
    <div className={styles.bar} data-my-turn={(g.isMyTurn && !g.paused) || undefined} style={{ ['--c' as string]: who?.color ?? 'var(--accent)' }}>
      <div className={styles.head}>
        {who && <TokenAvatar token={who.token} color={who.color} size={34} ring={g.isMyTurn} />}
        <div className={styles.titles}>
          <span className={styles.title}>
            {title}
            {!g.isMyTurn && waiting && !g.paused && !g.finished && <Spinner size={13} />}
          </span>
          {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
        </div>
        {timers.decision.active && !g.finished && (
          <span className={styles.timer} data-low={timers.decision.seconds <= 10 || undefined} title="Decision timer">
            {timers.decision.seconds}s
          </span>
        )}
        {g.isHotSeat && !g.finished && <SeatSwitcher code={code} />}
      </div>

      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={key}
          className={styles.body}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18 }}
        >
          {game.auction && !g.paused && (
            <Button variant="soft" icon="gavel" block onClick={() => ui.open({ kind: 'auction' })}>
              Auction: {spaceName(game.auction.space)} · {formatMoney(game.auction.highestBid)}
            </Button>
          )}
          {g.finished && (
            <Button variant="primary" icon="trophy" block onClick={() => ui.open({ kind: 'results' })}>
              Final standings
            </Button>
          )}
          {g.isSpectator ? (
            <SpectatorActions code={code} />
          ) : (
            legal &&
            actorPlayer &&
            !g.finished && (
              <>
                {g.isMyTurn && <TurnActions code={code} legal={legal} player={actorPlayer} />}
                <ManageTradeRow code={code} legal={legal} />
              </>
            )
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
