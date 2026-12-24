import { useGameDialogsModel, useGameUi } from '../../../../core';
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
  const m = useGameDialogsModel(code);
  const panel = ui.panel;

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
      <AuctionSheet code={code} open={m.auctionOpen} onMinimize={m.minimizeAuction} />
      <MortgageDecisionSheet code={code} />
      <PauseOverlay code={code} />
      <HandoffOverlay code={code} />
      <GameOver code={code} open={m.resultsOpen} onClose={m.closeResults} />
      <CardReveal code={code} suppressed={m.cardSuppressed} />
    </>
  );
}
