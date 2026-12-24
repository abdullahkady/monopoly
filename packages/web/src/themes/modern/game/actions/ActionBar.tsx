import { AnimatePresence, motion } from 'motion/react';
import { useActionBarModel } from '../../../../core';
import { Button } from '../../ui/Button';
import { Spinner } from '../../ui/controls';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { SeatSwitcher } from './SeatSwitcher';
import { ReclaimActions, SpectatorActions } from './SpectatorActions';
import { ManageTradeRow, TurnActions } from './TurnActions';
import styles from './ActionBar.module.css';

export function ActionBar({ code }: { code: string }) {
  const m = useActionBarModel(code);
  if (!m.ready) return null;
  const { title, subtitle, who, busy } = m.headline;

  return (
    <div className={styles.bar} data-my-turn={m.myTurn || undefined} style={{ ['--c' as string]: who?.color ?? 'var(--accent)' }}>
      <div className={styles.head}>
        {who && <TokenAvatar token={who.token} color={who.color} size={34} ring={m.isMyTurn} />}
        <div className={styles.titles}>
          <span className={styles.title} data-testid="action-title">
            {title}
            {busy && <Spinner size={13} />}
          </span>
          {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
        </div>
        {m.timer && (
          <span className={styles.timer} data-low={m.timer.low || undefined} title="Decision timer">
            {m.timer.seconds}s
          </span>
        )}
        {m.showSeatSwitcher && <SeatSwitcher code={code} />}
      </div>

      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={m.bodyKey}
          className={styles.body}
          onClickCapture={m.tapGuard.onClickCapture}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8, pointerEvents: 'none' }}
          transition={{ duration: 0.18 }}
        >
          {m.auctionLabel && (
            <Button variant="soft" icon="gavel" block onClick={m.openAuction}>
              {m.auctionLabel}
            </Button>
          )}
          {m.finished && (
            <Button variant="primary" icon="trophy" block onClick={m.openResults}>
              Final standings
            </Button>
          )}
          {m.turn && (
            <>
              {m.isMyTurn && <TurnActions code={code} legal={m.turn.legal} player={m.turn.player} />}
              <ManageTradeRow code={code} legal={m.turn.legal} />
            </>
          )}
        </motion.div>
      </AnimatePresence>
      {/* Outside the keyed body: it must not remount (and lose an open confirm) on every game step. */}
      {m.isSpectator ? <SpectatorActions code={code} /> : !m.finished && <ReclaimActions code={code} />}
    </div>
  );
}
