import { AnimatePresence, motion } from 'motion/react';
import { formatMoney, readableTextColor, useAuctionSheetModel } from '../../../../core';
import { Button } from '../../ui/Button';
import { Stepper } from '../../ui/controls';
import { Sheet } from '../../ui/Sheet';
import { TokenAvatar } from '../../ui/TokenAvatar';
import styles from './dialogs.module.css';

export function AuctionSheet({ code, open, onMinimize }: { code: string; open: boolean; onMinimize(): void }) {
  const m = useAuctionSheetModel(code);
  if (!m) return <Sheet open={false} />;
  const { a, band } = m;
  const space = a.space!;

  return (
    <Sheet
      open={open}
      onClose={m.myTurn ? undefined : onMinimize}
      dismissible={!m.myTurn}
      title="Auction"
      subtitle={m.subtitle}
      size="sm"
      testId="auction-sheet"
    >
      <div className={styles.auction}>
        <div className={styles.auctionCard} style={{ background: band, color: readableTextColor(band) }}>
          <span className={styles.kicker}>Up for auction</span>
          <strong>{space.name}</strong>
        </div>

        <div className={styles.bidBox} data-testid="highest-bid" data-amount={a.highestBid} data-bidder={a.highestBidder?.id}>
          <span className={styles.kicker}>{a.highestBidder ? 'Highest bid' : 'No bids yet'}</span>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={a.highestBid}
              className={styles.bid}
              initial={{ y: 16, opacity: 0, scale: 0.9 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -16, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
            >
              {formatMoney(a.highestBid)}
            </motion.span>
          </AnimatePresence>
          {a.highestBidder && (
            <span className={styles.bidder}>
              <TokenAvatar token={a.highestBidder.token} color={a.highestBidder.color} size={22} /> {a.highestBidder.name}
            </span>
          )}
        </div>

        <div className={styles.bidders} aria-label="Bidders">
          {m.bidders.map(({ player: p, active, current }) => (
            <span key={p.id} className={styles.bidderChip} data-current={current || undefined} data-out={!active || undefined}>
              <TokenAvatar token={p.token} color={p.color} size={28} ring={current} dimmed={!active} />
              <span>{p.name}</span>
            </span>
          ))}
        </div>

        {m.myTurn && a.me ? (
          <div className={styles.bidControls}>
            <p className={styles.turnLine} style={{ color: a.me.color }}>
              {m.turnLabel} · cash {formatMoney(a.maxBid)}
            </p>
            <div className={styles.quickBids}>
              {a.quickBids.map((q) => (
                <Button key={q.label} variant="soft" onClick={() => a.bid(q.amount)} hint={formatMoney(q.amount)}>
                  {q.label}
                </Button>
              ))}
            </div>
            <div className={styles.customBid}>
              <Stepper label="Bid amount" value={m.custom} onCommit={m.setCustom} min={m.customMin} max={m.customMax} step={5} prefix="$" />
              <Button variant="primary" disabled={!m.canBidCustom} onClick={m.bidCustom}>
                Bid {formatMoney(m.custom)}
              </Button>
            </div>
            <Button variant="ghost" onClick={a.pass} block>
              Drop out
            </Button>
          </div>
        ) : (
          <p className={styles.waitLine}>{m.waitLabel}</p>
        )}
      </div>
    </Sheet>
  );
}
