import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useGame } from '../../../../core';
import { Button } from '../../ui/Button';
import { TokenAvatar } from '../../ui/TokenAvatar';
import styles from './overlays.module.css';

/**
 * Hot-seat: covers the screen between two local players so nobody acts for the wrong seat.
 * Skipped during auctions, where bids are public and the bidder changes every few seconds.
 */
export function HandoffOverlay({ code }: { code: string }) {
  const g = useGame(code);
  const seat = g.needsHandoff && !g.paused && !g.finished && g.game?.phase !== 'auction' ? g.activeSeat : null;
  const player = seat ? g.player(seat.playerId) : null;

  return createPortal(
    <AnimatePresence>
      {seat && player && (
        <motion.div
          key={seat.playerId}
          className={styles.fullscreen}
          data-modern-root
          style={{ ['--c' as string]: player.color }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label={`Pass the device to ${player.name}`}
        >
          <motion.div className={styles.handoff} initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }}>
            <TokenAvatar token={player.token} color={player.color} size={88} ring />
            <p className={styles.kicker}>Pass the device to</p>
            <h2 className={styles.handoffName}>{player.name}</h2>
            <Button variant="primary" size="lg" icon="hand" onClick={g.acknowledgeHandoff}>
              I'm {player.name} — let's go
            </Button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
