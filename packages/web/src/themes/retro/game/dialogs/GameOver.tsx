import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { formatMoney, ordinal, standings, useAppNavigation, useGame, useReducedMotion } from '../../../../core';
import { Banknote, DENOMINATIONS } from '../../ui/Banknotes';
import { Button } from '../../ui/Button';
import { TokenAvatar } from '../../ui/TokenAvatar';
import styles from './overlays.module.css';

export function GameOver({ code, open, onClose }: { code: string; open: boolean; onClose(): void }) {
  const g = useGame(code);
  const nav = useAppNavigation();
  const reduced = useReducedMotion();
  const game = g.game;
  const show = open && g.finished && !!game;
  const rows = game ? standings(game) : [];
  const winner = g.winner;
  const iWon = !!winner && g.myPlayerIds.includes(winner.id);

  return createPortal(
    <AnimatePresence>
      {show && (
        <motion.div
          className={styles.fullscreen}
          data-retro-root
          data-tone="celebrate"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="Game over"
        >
          {!reduced && (
            <div className={styles.confetti} aria-hidden>
              {Array.from({ length: 22 }, (_, i) => (
                <motion.span
                  key={i}
                  style={{ left: `${(i * 37) % 100}%` }}
                  initial={{ y: '-12vh', rotate: 0, opacity: 0 }}
                  animate={{ y: '110vh', rotate: 540 * (i % 2 ? 1 : -1), opacity: [0, 1, 1, 0.6] }}
                  transition={{ duration: 3.6 + (i % 5) * 0.5, delay: (i % 7) * 0.3, ease: 'easeIn' }}
                >
                  <Banknote note={DENOMINATIONS[i % DENOMINATIONS.length]!} size="md" />
                </motion.span>
              ))}
            </div>
          )}
          <motion.div className={styles.resultCard} initial={{ y: 30, scale: 0.95 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
            {winner ? (
              <div className={styles.winner}>
                <TokenAvatar token={winner.token} color={winner.color} size={84} ring />
                <p className={styles.ribbon}>{iWon && !g.isHotSeat ? 'You win!' : 'Winner'}</p>
                <h2 className={styles.winnerName}>{winner.name}</h2>
                {game?.endReason && (
                  <p className={styles.endReason}>
                    {game.endReason === 'time-limit'
                      ? 'Highest net worth when time ran out'
                      : game.endReason === 'resignation'
                        ? 'Everyone else resigned'
                        : 'Last player standing — everyone else went broke'}
                  </p>
                )}
              </div>
            ) : (
              <h2 className={styles.winnerName}>Game over</h2>
            )}
            <ol className={styles.standings}>
              {rows.map((r) => (
                <li key={r.player.id} className={styles.standing} data-out={r.player.bankrupt || undefined}>
                  <span className={styles.rank}>{ordinal(r.rank)}</span>
                  <TokenAvatar token={r.player.token} color={r.player.color} size={30} dimmed={r.player.bankrupt} />
                  <span className={styles.standingName}>{r.player.name}</span>
                  <span className={styles.standingWorth}>{r.player.bankrupt ? 'Bankrupt' : formatMoney(r.netWorth)}</span>
                </li>
              ))}
            </ol>
            <div className={styles.resultActions}>
              <Button onClick={onClose}>View board</Button>
              <Button variant="primary" icon="home" onClick={nav.goHome}>
                Home
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
