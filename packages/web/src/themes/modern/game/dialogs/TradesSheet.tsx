import { useOpenTrades, useTradeCardModel, type TradeOffer } from '../../../../core';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { TradeSideSummary } from './TradeComposer';
import styles from './trade.module.css';

function TradeCard({ code, trade, viewer }: { code: string; trade: TradeOffer; viewer: string }) {
  const m = useTradeCardModel(code, trade, viewer);
  if (!m) return null;
  const { me, other } = m;

  return (
    <article className={styles.tradeCard}>
      <header className={styles.tradeHead}>
        <TokenAvatar token={other.token} color={other.color} size={30} />
        <span>
          {m.incoming ? (
            <>
              <strong>{other.name}</strong> offers {m.isHotSeat ? <strong>{me.name}</strong> : 'you'} a trade
            </>
          ) : (
            <>
              {m.isHotSeat ? `${me.name}'s` : 'Your'} offer to <strong>{other.name}</strong>
            </>
          )}
        </span>
      </header>
      <div className={styles.review}>
        {m.sides.map(({ label, side }) => (
          <div key={label} className={styles.reviewSide}>
            <span className={styles.reviewLabel}>{label}</span>
            <TradeSideSummary side={side} mortgagedOf={m.mortgagedOf} />
          </div>
        ))}
      </div>
      <div className={styles.tradeActions}>
        {m.incoming ? (
          <>
            <Button variant="primary" icon="check" disabled={!m.canAccept} onClick={m.accept}>
              Accept
            </Button>
            <Button onClick={m.counter}>Counter</Button>
            <Button variant="ghost" onClick={m.reject}>
              Reject
            </Button>
          </>
        ) : (
          <Button variant="ghost" icon="close" disabled={!m.canCancel} onClick={m.withdraw}>
            Withdraw offer
          </Button>
        )}
      </div>
    </article>
  );
}

export function TradesSheet({ code, open, onClose }: { code: string; open: boolean; onClose(): void }) {
  const trades = useOpenTrades(code);
  return (
    <Sheet open={open} onClose={onClose} title="Trades" size="md">
      {trades.length === 0 ? (
        <p className={styles.nothing}>No open trades.</p>
      ) : (
        <div className={styles.tradeList}>
          {trades.map(({ trade, viewer }) => (
            <TradeCard key={trade.id} code={code} trade={trade} viewer={viewer} />
          ))}
        </div>
      )}
    </Sheet>
  );
}
