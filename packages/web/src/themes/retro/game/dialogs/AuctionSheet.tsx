import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { formatMoney, GROUP_COLORS, readableTextColor, useAuction, useGame } from '../../../../core';
import { Button } from '../../ui/Button';
import { Stepper } from '../../ui/controls';
import { Sheet } from '../../ui/Sheet';
import { TokenAvatar } from '../../ui/TokenAvatar';
import styles from './dialogs.module.css';

export function AuctionSheet({ code, open, onMinimize }: { code: string; open: boolean; onMinimize(): void }) {
  const a = useAuction(code);
  const g = useGame(code);
  const [custom, setCustom] = useState(0);
  const minBid = a?.minBid ?? null;

  useEffect(() => {
    if (minBid !== null) setCustom(minBid);
  }, [minBid]);

  if (!a || !a.space) return <Sheet open={false} />;
  const space = a.space;
  const band = space.kind === 'street' ? GROUP_COLORS[space.group] : '#2b2b2b';
  const myTurn = !!a.mySeat && minBid !== null;

  return (
    <Sheet
      open={open}
      onClose={myTurn ? undefined : onMinimize}
      dismissible={!myTurn}
      title="Auction"
      subtitle={`${space.name} · list price ${formatMoney(space.price)}`}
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
          {g.players
            .filter((p) => !p.bankrupt)
            .map((p) => {
              const active = a.auction.activeBidders.includes(p.id);
              const current = a.auction.currentBidder === p.id;
              return (
                <span key={p.id} className={styles.bidderChip} data-current={current || undefined} data-out={!active || undefined}>
                  <TokenAvatar token={p.token} color={p.color} size={28} ring={current} dimmed={!active} />
                  <span>{p.name}</span>
                </span>
              );
            })}
        </div>

        {myTurn && a.me ? (
          <div className={styles.bidControls}>
            <p className={styles.turnLine} style={{ color: a.me.color }}>
              {g.isHotSeat ? `${a.me.name}, your bid` : 'Your bid'} · cash {formatMoney(a.maxBid)}
            </p>
            <div className={styles.quickBids}>
              {a.quickBids.map((q) => (
                <Button key={q.label} variant="soft" onClick={() => a.bid(q.amount)} hint={formatMoney(q.amount)}>
                  {q.label}
                </Button>
              ))}
            </div>
            <div className={styles.customBid}>
              <Stepper label="Bid amount" value={custom} onCommit={setCustom} min={minBid ?? 1} max={Math.max(minBid ?? 1, a.maxBid)} step={5} prefix="$" />
              <Button variant="primary" disabled={custom > a.maxBid || custom < (minBid ?? 1)} onClick={() => a.bid(custom)}>
                Bid {formatMoney(custom)}
              </Button>
            </div>
            <Button variant="ghost" onClick={a.pass} block>
              Drop out
            </Button>
          </div>
        ) : (
          <p className={styles.waitLine}>
            {a.currentBidder ? `Waiting for ${a.currentBidder.name} to bid or drop out…` : 'Waiting…'}
          </p>
        )}
      </div>
    </Sheet>
  );
}
