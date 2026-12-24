import { tradeFromPerspective, useActions, useGame, useLegal, type TradeOffer } from '../../../../core';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { useGameUi } from '../GameUi';
import { TradeSideSummary } from './TradeComposer';
import styles from './trade.module.css';

function TradeCard({ code, trade, viewer }: { code: string; trade: TradeOffer; viewer: string }) {
  const g = useGame(code);
  const ui = useGameUi();
  const legal = useLegal(code, viewer);
  const actions = useActions(code);
  const view = tradeFromPerspective(trade, viewer);
  const me = g.player(viewer);
  const other = g.player(view.counterpart);
  const mortgagedOf = (i: number) => !!g.game?.properties[i]?.mortgaged;
  if (!me || !other) return null;
  const canAccept = legal?.tradesToRespond.includes(trade.id);
  const canCancel = legal?.tradesToCancel.includes(trade.id);

  return (
    <article className={styles.tradeCard}>
      <header className={styles.tradeHead}>
        <TokenAvatar token={other.token} color={other.color} size={30} />
        <span>
          {view.incoming ? (
            <>
              <strong>{other.name}</strong> offers {g.isHotSeat ? <strong>{me.name}</strong> : 'you'} a trade
            </>
          ) : (
            <>
              {g.isHotSeat ? `${me.name}'s` : 'Your'} offer to <strong>{other.name}</strong>
            </>
          )}
        </span>
      </header>
      <div className={styles.review}>
        <div className={styles.reviewSide}>
          <span className={styles.reviewLabel}>{view.incoming ? 'You get' : 'They get'}</span>
          <TradeSideSummary side={view.incoming ? view.gets : view.gives} mortgagedOf={mortgagedOf} />
        </div>
        <div className={styles.reviewSide}>
          <span className={styles.reviewLabel}>{view.incoming ? 'You give' : 'You get'}</span>
          <TradeSideSummary side={view.incoming ? view.gives : view.gets} mortgagedOf={mortgagedOf} />
        </div>
      </div>
      <div className={styles.tradeActions}>
        {view.incoming ? (
          <>
            <Button variant="primary" icon="check" disabled={!canAccept} onClick={() => actions.acceptTrade(viewer, trade.id)}>
              Accept
            </Button>
            <Button
              onClick={() => {
                g.setViewAs(viewer);
                ui.open({ kind: 'trade', counter: trade });
              }}
            >
              Counter
            </Button>
            <Button variant="ghost" onClick={() => actions.rejectTrade(viewer, trade.id)}>
              Reject
            </Button>
          </>
        ) : (
          <Button variant="ghost" icon="close" disabled={!canCancel} onClick={() => actions.cancelTrade(viewer, trade.id)}>
            Withdraw offer
          </Button>
        )}
      </div>
    </article>
  );
}

export function TradesSheet({ code, open, onClose }: { code: string; open: boolean; onClose(): void }) {
  const g = useGame(code);
  const mine = new Set(g.myPlayerIds);
  const trades = (g.game?.trades ?? []).filter((t) => t.status === 'open' && (mine.has(t.to) || mine.has(t.from)));
  return (
    <Sheet open={open} onClose={onClose} title="Trades" size="md">
      {trades.length === 0 ? (
        <p className={styles.nothing}>No open trades.</p>
      ) : (
        <div className={styles.tradeList}>
          {trades.map((t) => (
            <TradeCard key={t.id} code={code} trade={t} viewer={mine.has(t.to) ? t.to : t.from} />
          ))}
        </div>
      )}
    </Sheet>
  );
}
