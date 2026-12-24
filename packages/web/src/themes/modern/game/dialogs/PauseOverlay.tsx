import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  formatRelativeTime,
  joinNames,
  seatPermissions,
  useActions,
  useGame,
  useRoom,
  useSeatTakeovers,
  useSession,
  type RoomSnapshot,
  type Seat,
} from '../../../../core';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { TakeSeatButton } from '../actions/TakeSeatButton';
import { useGameUi } from '../GameUi';
import styles from './overlays.module.css';

function SeatFix({ code, seat, room }: { code: string; seat: Seat; room: RoomSnapshot }) {
  const { clientId } = useSession();
  const actions = useActions(code);
  const takeover = useSeatTakeovers(code).forSeat(seat.playerId);
  const perms = seatPermissions(seat, room, clientId);
  const others = room.members.filter((m) => m.connected && m.clientId !== clientId);
  const c = seat.controller;
  const status =
    c.kind === 'vacant'
      ? 'Open seat'
      : c.kind === 'bot'
        ? 'Played by the bot'
        : !seat.connected
          ? 'Disconnected'
          : `Played by ${room.members.find((m) => m.clientId === c.clientId)?.displayName ?? 'someone else'}`;
  return (
    <li className={styles.seatFix} data-testid={`seat-fix-${seat.playerId}`}>
      <TokenAvatar token={seat.token} color={seat.color} size={34} dimmed />
      <span className={styles.seatFixName}>
        <strong>{seat.name}</strong>
        <span>{status}</span>
      </span>
      <span className={styles.seatFixActions}>
        {takeover?.reason === 'reclaim' ? (
          <TakeSeatButton code={code} takeover={takeover} size="sm" variant="primary" />
        ) : (
          perms.canTake && (
            <Button size="sm" variant="primary" onClick={() => actions.assignSeat(seat.playerId, { kind: 'me' })}>
              Play as
            </Button>
          )
        )}
        {perms.canHandToBot && (
          <Button size="sm" icon="bot" onClick={() => actions.assignSeat(seat.playerId, { kind: 'bot' })}>
            Bot
          </Button>
        )}
        {perms.canAssignToOthers && others.length > 0 && (
          <select
            className={styles.assignSelect}
            aria-label={`Give ${seat.name} to`}
            value=""
            onChange={(e) => e.target.value && actions.assignSeat(seat.playerId, { kind: 'client', clientId: e.target.value })}
          >
            <option value="">Give to…</option>
            {others.map((m) => (
              <option key={m.clientId} value={m.clientId}>
                {m.displayName}
              </option>
            ))}
          </select>
        )}
      </span>
    </li>
  );
}

export function PauseOverlay({ code }: { code: string }) {
  const view = useRoom(code);
  const g = useGame(code);
  const ui = useGameUi();
  const actions = useActions(code);
  const { reclaims } = useSeatTakeovers(code);
  const room = view.room;
  const pause = room?.paused ?? null;
  const show = !!room && !!pause && !g.finished;

  let body = null;
  if (show && room && pause) {
    const byName = pause.by ? room.members.find((m) => m.clientId === pause.by)?.displayName : null;
    const lost = pause.disconnectedPlayers.map((id) => g.seat(id)?.name ?? id);
    const reclaimIds = new Set(reclaims.map((t) => t.seat.playerId));
    const needsHelp = room.seats.filter(
      (s) =>
        reclaimIds.has(s.playerId) ||
        (!g.player(s.playerId)?.bankrupt && (s.controller.kind === 'vacant' || (s.controller.kind === 'human' && !s.connected))),
    );
    const canResume = view.isHost || g.mySeats.length > 0;
    body = (
      <motion.div className={styles.pauseCard} initial={{ y: 24, scale: 0.96 }} animate={{ y: 0, scale: 1 }}>
        <span className={styles.pauseIcon}>
          <Icon name="pause" size={30} />
        </span>
        <h2 className={styles.pauseTitle}>Game paused</h2>
        <p className={styles.pauseReason}>
          {pause.reason === 'disconnect'
            ? `${joinNames(lost)} lost connection.`
            : byName
              ? `Paused by ${byName} ${formatRelativeTime(pause.since, room.serverNow)}.`
              : 'The game is on hold.'}
        </p>
        {needsHelp.length > 0 && (
          <>
            <p className={styles.pauseHint}>
              {needsHelp.every((s) => reclaimIds.has(s.playerId))
                ? 'You played here before — take your seat back:'
                : 'Wait for them to come back, or let someone else take over:'}
            </p>
            <ul className={styles.seatFixes}>
              {needsHelp.map((s) => (
                <SeatFix key={s.playerId} code={code} seat={s} room={room} />
              ))}
            </ul>
          </>
        )}
        <div className={styles.pauseActions}>
          {canResume && (
            <Button variant="primary" size="lg" icon="play" onClick={() => actions.resume()}>
              Resume game
            </Button>
          )}
          <Button variant="ghost" icon="settings" onClick={() => ui.open({ kind: 'menu' })}>
            {view.isHost ? 'Rules & menu' : 'Menu'}
          </Button>
        </div>
      </motion.div>
    );
  }

  return createPortal(
    <AnimatePresence>
      {show && (
        <motion.div
          className={styles.fullscreen}
          data-modern-root
          data-tone="pause"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="Game paused"
        >
          {body}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
