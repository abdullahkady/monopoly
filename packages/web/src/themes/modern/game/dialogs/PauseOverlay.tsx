import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { usePauseOverlayModel, useSeatFixModel, type RoomSnapshot, type Seat } from '../../../../core';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { TakeSeatButton } from '../actions/TakeSeatButton';
import styles from './overlays.module.css';

function SeatFix({ code, seat, room }: { code: string; seat: Seat; room: RoomSnapshot }) {
  const m = useSeatFixModel(code, seat, room);
  return (
    <li className={styles.seatFix} data-testid={`seat-fix-${seat.playerId}`}>
      <TokenAvatar token={seat.token} color={seat.color} size={34} dimmed />
      <span className={styles.seatFixName}>
        <strong>{seat.name}</strong>
        <span>{m.status}</span>
      </span>
      <span className={styles.seatFixActions}>
        {m.reclaim ? (
          <TakeSeatButton code={code} takeover={m.reclaim} size="sm" variant="primary" />
        ) : (
          m.canTake && (
            <Button size="sm" variant="primary" onClick={m.take}>
              Play as
            </Button>
          )
        )}
        {m.canHandToBot && (
          <Button size="sm" icon="bot" onClick={m.handToBot}>
            Bot
          </Button>
        )}
        {m.giveTo.length > 0 && (
          <select className={styles.assignSelect} aria-label={`Give ${seat.name} to`} value="" onChange={(e) => m.give(e.target.value)}>
            <option value="">Give to…</option>
            {m.giveTo.map((member) => (
              <option key={member.clientId} value={member.clientId}>
                {member.displayName}
              </option>
            ))}
          </select>
        )}
      </span>
    </li>
  );
}

export function PauseOverlay({ code }: { code: string }) {
  const m = usePauseOverlayModel(code);
  const room = m.room;

  return createPortal(
    <AnimatePresence>
      {m.show && room && (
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
          <motion.div className={styles.pauseCard} initial={{ y: 24, scale: 0.96 }} animate={{ y: 0, scale: 1 }}>
            <span className={styles.pauseIcon}>
              <Icon name="pause" size={30} />
            </span>
            <h2 className={styles.pauseTitle}>Game paused</h2>
            <p className={styles.pauseReason}>{m.reason}</p>
            {m.needsHelp.length > 0 && (
              <>
                <p className={styles.pauseHint}>{m.helpHint}</p>
                <ul className={styles.seatFixes}>
                  {m.needsHelp.map((s) => (
                    <SeatFix key={s.playerId} code={code} seat={s} room={room} />
                  ))}
                </ul>
              </>
            )}
            <div className={styles.pauseActions}>
              {m.canResume && (
                <Button variant="primary" size="lg" icon="play" onClick={m.resume}>
                  Resume game
                </Button>
              )}
              <Button variant="ghost" icon="settings" onClick={m.openMenu}>
                {m.menuLabel}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
