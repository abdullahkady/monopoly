import { AnimatePresence, motion } from 'motion/react';
import { formatMoney, spaceName, useGame, useLegal, useRoomTimers, useTapGuard, type LegalActions } from '../../../../core';
import { Button } from '../../ui/Button';
import { Spinner } from '../../ui/controls';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { useGameUi } from '../GameUi';
import { SeatSwitcher } from './SeatSwitcher';
import { ReclaimActions, SpectatorActions } from './SpectatorActions';
import { ManageTradeRow, TurnActions } from './TurnActions';
import styles from './ActionBar.module.css';

/** Which decision buttons TurnActions shows; when it changes, the rows below them move. */
function decisionShape(legal: LegalActions | null): string {
  if (!legal) return '';
  return [
    legal.canRoll,
    legal.canEndTurn,
    legal.canBuy || legal.canDecline,
    !!legal.canChooseIncomeTax,
    legal.canPayDebt || legal.canDeclareBankruptcy,
    legal.mortgageDecisions.length > 0,
    legal.canPayJailFine,
    legal.canUseJailCard,
  ]
    .map(Number)
    .join('');
}

export function ActionBar({ code }: { code: string }) {
  const g = useGame(code);
  const actor = g.controlledSeat;
  const legal = useLegal(code, actor?.playerId);
  const timers = useRoomTimers(code);
  const ui = useGameUi();
  const game = g.game;
  const key = `${g.activeSeat?.playerId ?? 'none'}-${game?.phase}-${g.finished}`;
  // The second tap of a double-tap must not land on whatever slid under the finger (Buy, Trade, ...).
  const tapGuard = useTapGuard(`${key}:${g.paused}:${g.isMyTurn ? decisionShape(legal) : ''}`);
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
  const showAuction = !!game.auction && !g.paused;
  const showTurn = !g.isSpectator && !!legal && !!actorPlayer && !g.finished;

  return (
    <div className={styles.bar} data-my-turn={(g.isMyTurn && !g.paused) || undefined} style={{ ['--c' as string]: who?.color ?? 'var(--accent)' }}>
      <div className={styles.head}>
        {who && <TokenAvatar token={who.token} color={who.color} size={34} ring={g.isMyTurn} />}
        <div className={styles.titles}>
          <span className={styles.title} data-testid="action-title">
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
          onClickCapture={tapGuard.onClickCapture}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8, pointerEvents: 'none' }}
          transition={{ duration: 0.18 }}
        >
          {showAuction && (
            <Button variant="soft" icon="gavel" block onClick={() => ui.open({ kind: 'auction' })}>
              Auction: {spaceName(game.auction!.space)} · {formatMoney(game.auction!.highestBid)}
            </Button>
          )}
          {g.finished && (
            <Button variant="primary" icon="trophy" block onClick={() => ui.open({ kind: 'results' })}>
              Final standings
            </Button>
          )}
          {showTurn && legal && actorPlayer && (
            <>
              {g.isMyTurn && <TurnActions code={code} legal={legal} player={actorPlayer} />}
              <ManageTradeRow code={code} legal={legal} />
            </>
          )}
        </motion.div>
      </AnimatePresence>
      {/* Outside the keyed body: it must not remount (and lose an open confirm) on every game step. */}
      {g.isSpectator ? <SpectatorActions code={code} /> : !g.finished && <ReclaimActions code={code} />}
    </div>
  );
}
