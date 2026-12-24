import { formatMoney, mortgageInterest, ownableSpace, unmortgageCost, useActions, useGame, useLegal } from '../../../../core';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { TitleDeed } from './TitleDeed';
import styles from './dialogs.module.css';

/** A seat of mine received a mortgaged property and must decide: lift the mortgage now or keep it. */
export function MortgageDecisionSheet({ code }: { code: string }) {
  const g = useGame(code);
  const seat = g.activeSeat;
  const legal = useLegal(code, seat?.playerId);
  const actions = useActions(code);
  const game = g.game;
  const index = legal?.mortgageDecisions[0];
  const space = index === undefined ? null : ownableSpace(index);
  const open = !!seat && !!game && !!space && index !== undefined && !g.paused;

  let body = null;
  if (open && game && space && seat && index !== undefined) {
    const cost = unmortgageCost(game, index);
    const fee = game.rules.mortgageTransferFee ? mortgageInterest(game, index) : 0;
    const cash = g.player(seat.playerId)?.cash ?? 0;
    body = (
      <>
        <p className={styles.lead}>
          {g.isHotSeat ? `${seat.name} received` : 'You received'} <strong>{space.name}</strong>, which is mortgaged.
        </p>
        <TitleDeed space={space} property={game.properties[index] ?? null} doubleRent={game.rules.doubleRentOnUnimprovedMonopoly} />
        <div className={styles.choice}>
          <Button
            variant="primary"
            size="lg"
            disabled={cash < cost}
            onClick={() => actions.resolveMortgagedProperty(seat.playerId, index, true)}
            hint={cash < cost ? 'Not enough cash' : `Mortgage + ${Math.round(game.rules.mortgageInterestRate * 100)}% interest`}
          >
            Unmortgage now · {formatMoney(cost)}
          </Button>
          <Button
            size="lg"
            onClick={() => actions.resolveMortgagedProperty(seat.playerId, index, false)}
            hint={fee ? `Pay ${formatMoney(fee)} interest now, full price later` : 'Lift it later'}
          >
            Keep mortgaged{fee ? ` · ${formatMoney(fee)}` : ''}
          </Button>
        </div>
      </>
    );
  }
  return (
    <Sheet open={open} title="Mortgaged property" size="sm" dismissible={false}>
      {body}
    </Sheet>
  );
}
