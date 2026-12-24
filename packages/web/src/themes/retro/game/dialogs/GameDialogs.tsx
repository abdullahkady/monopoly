import { useState } from 'react';
import { useAuction, useGame, useLiveEvents, useNotices } from '../../../../core';
import { useGameUi } from '../GameUi';
import { AuctionSheet } from './AuctionSheet';
import { CardReveal } from './CardReveal';
import { GameOver } from './GameOver';
import { HandoffOverlay } from './HandoffOverlay';
import { ManageSheet } from './ManageSheet';
import { MenuSheet } from './MenuSheet';
import { MortgageDecisionSheet } from './MortgageDecisionSheet';
import { PauseOverlay } from './PauseOverlay';
import { SpaceSheet } from './SpaceSheet';
import { TradeComposer } from './TradeComposer';
import { TradesSheet } from './TradesSheet';

/** Every modal of the game screen; which sheet is open lives in GameUi. */
export function GameDialogs({ code }: { code: string }) {
  const ui = useGameUi();
  const g = useGame(code);
  const auction = useAuction(code);
  const { push } = useNotices();
  const panel = ui.panel;

  // Auctions pop open for everyone; observers may minimise until the next auction.
  const auctionKey = g.game?.auction ? `${g.game.turnNumber}-${g.game.auction.space}` : null;
  const [minimized, setMinimized] = useState<string | null>(null);
  const myBid = !!auction?.mySeat && auction.minBid !== null;
  const auctionOpen =
    !!auctionKey && !g.paused && (myBid || panel?.kind === 'auction' || (minimized !== auctionKey && panel === null));

  const [resultsDismissed, setResultsDismissed] = useState(false);

  useLiveEvents(code, (e) => {
    if (e.type === 'TRADE_PROPOSED' && g.myPlayerIds.includes(e.to)) {
      const from = g.player(e.from)?.name ?? 'Someone';
      const to = g.isHotSeat ? ` to ${g.player(e.to)?.name ?? ''}` : '';
      push({ level: 'info', message: `${from} sent a trade offer${to}. Open Trades to respond.`, code });
    }
  });

  return (
    <>
      <SpaceSheet code={code} index={panel?.kind === 'space' ? panel.index : null} onClose={ui.close} />
      <ManageSheet code={code} open={panel?.kind === 'manage'} onClose={ui.close} />
      <TradeComposer
        code={code}
        open={panel?.kind === 'trade'}
        onClose={ui.close}
        partner={panel?.kind === 'trade' ? panel.partner : undefined}
        counter={panel?.kind === 'trade' ? panel.counter : undefined}
      />
      <TradesSheet code={code} open={panel?.kind === 'trades'} onClose={ui.close} />
      <MenuSheet code={code} open={panel?.kind === 'menu'} onClose={ui.close} />
      <AuctionSheet
        code={code}
        open={auctionOpen}
        onMinimize={() => {
          setMinimized(auctionKey);
          if (panel?.kind === 'auction') ui.close();
        }}
      />
      <MortgageDecisionSheet code={code} />
      <PauseOverlay code={code} />
      <HandoffOverlay code={code} />
      <GameOver
        code={code}
        open={panel?.kind === 'results' || (!resultsDismissed && panel === null)}
        onClose={() => {
          setResultsDismissed(true);
          ui.close();
        }}
      />
      <CardReveal code={code} suppressed={g.needsHandoff && g.game?.phase !== 'auction'} />
    </>
  );
}
