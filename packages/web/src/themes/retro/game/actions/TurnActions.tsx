import {
  debtGuidance,
  formatMoney,
  GROUP_COLORS,
  ownedSpaces,
  propertyOnOffer,
  useActions,
  useGame,
  type LegalActions,
  type Player,
} from '../../../../core';
import { Button } from '../../ui/Button';
import { useConfirm } from '../../ui/Confirm';
import { useGameUi } from '../GameUi';
import styles from './ActionBar.module.css';

/** The decision buttons for the seat the game is waiting on. */
export function TurnActions({ code, legal, player }: { code: string; legal: LegalActions; player: Player }) {
  const actions = useActions(code);
  const g = useGame(code);
  const ui = useGameUi();
  const [confirmDialog, confirm] = useConfirm();
  const game = g.game!;
  const id = player.id;

  const debt = debtGuidance(game, id);
  if (debt && (legal.canPayDebt || legal.canDeclareBankruptcy)) {
    const to = debt.creditor?.name ?? 'the bank';
    const bankrupt = async () => {
      const ok = await confirm({
        title: 'Declare bankruptcy?',
        body: (
          <p>
            {player.name} will leave the game and everything goes to {to}. This can't be undone.
          </p>
        ),
        confirmLabel: 'Declare bankruptcy',
        danger: true,
      });
      if (ok) await actions.declareBankruptcy(id);
    };
    return (
      <div className={styles.stack}>
        <div className={styles.notice} data-tone="danger">
          <strong>
            You owe {formatMoney(debt.debt.amount)} to {to}
          </strong>
          <span>
            {debt.shortfall > 0
              ? debt.hopeless
                ? `Even selling everything only raises ${formatMoney(debt.raisable)}.`
                : `Raise ${formatMoney(debt.shortfall)} more by selling buildings, mortgaging or trading.`
              : 'You have enough cash now.'}
          </span>
        </div>
        <div className={styles.row}>
          <Button variant="primary" size="lg" disabled={!legal.canPayDebt} onClick={() => actions.payDebt(id)}>
            Pay {formatMoney(debt.debt.amount)}
          </Button>
          {debt.shortfall > 0 && (
            <Button size="lg" icon="bank" onClick={() => ui.open({ kind: 'manage' })}>
              Raise cash
            </Button>
          )}
        </div>
        {legal.canDeclareBankruptcy && (
          <Button variant="ghost" size="sm" onClick={bankrupt}>
            Declare bankruptcy
          </Button>
        )}
        {confirmDialog}
      </div>
    );
  }

  if (game.phase === 'auction' && game.auction) {
    return null;
  }

  if (legal.mortgageDecisions.length > 0 && !legal.canRoll && !legal.canEndTurn && !legal.canBuy) {
    return <p className={styles.hint}>Decide what to do with the mortgaged property you received.</p>;
  }

  if (legal.canChooseIncomeTax) {
    const { flat, percent } = legal.canChooseIncomeTax;
    return (
      <div className={styles.stack}>
        <p className={styles.hint}>Income Tax: pay a flat amount or a percentage of your net worth.</p>
        <div className={styles.row}>
          <Button variant={flat <= percent ? 'primary' : 'secondary'} size="lg" onClick={() => actions.chooseIncomeTax(id, 'flat')}>
            Pay {formatMoney(flat)}
          </Button>
          <Button
            variant={percent < flat ? 'primary' : 'secondary'}
            size="lg"
            onClick={() => actions.chooseIncomeTax(id, 'percent')}
            hint={`${game.rules.incomeTaxPercent}% of net worth`}
          >
            Pay {formatMoney(percent)}
          </Button>
        </div>
      </div>
    );
  }

  if (legal.canBuy || legal.canDecline) {
    const offer = propertyOnOffer(game);
    const price = legal.buyPrice ?? offer?.space.price ?? 0;
    return (
      <div className={styles.stack}>
        <button type="button" className={styles.offer} onClick={() => offer && ui.open({ kind: 'space', index: offer.index })}>
          <span className={styles.offerDeed}>
            <span
              className={styles.offerSwatch}
              style={{ ['--g' as string]: offer?.space.kind === 'street' ? GROUP_COLORS[offer.space.group] : '#fffefa' }}
              aria-hidden
            />
            <span>{offer ? offer.space.name : 'This property'} is for sale</span>
          </span>
          <span className={styles.offerLink}>Title deed ›</span>
        </button>
        <div className={styles.row}>
          <Button
            variant="primary"
            size="lg"
            disabled={!legal.canBuy}
            onClick={() => actions.buy(id)}
            hint={legal.canBuy ? `Cash after: ${formatMoney(player.cash - price)}` : 'Not enough cash'}
          >
            Buy {formatMoney(price)}
          </Button>
          {legal.canDecline && (
            <Button size="lg" onClick={() => actions.decline(id)} hint={game.rules.auctionsEnabled ? 'Everyone can bid' : undefined}>
              {game.rules.auctionsEnabled ? 'Auction' : "Don't buy"}
            </Button>
          )}
        </div>
      </div>
    );
  }

  const inJail = player.inJail && (legal.canPayJailFine || legal.canUseJailCard);
  return (
    <div className={styles.stack}>
      {inJail && <p className={styles.hint}>You're in Jail (attempt {player.jailTurns + 1} of {game.rules.maxJailTurns}).</p>}
      <div className={styles.row}>
        {legal.canRoll && (
          <Button variant="primary" size="lg" icon="dice" onClick={() => actions.roll(id)}>
            {inJail ? 'Roll for doubles' : game.extraRollPending ? 'Roll again' : 'Roll dice'}
          </Button>
        )}
        {legal.canPayJailFine && (
          <Button size="lg" onClick={() => actions.payJailFine(id)}>
            Pay {formatMoney(game.rules.jailFine)}
          </Button>
        )}
        {legal.canUseJailCard && (
          <Button size="lg" onClick={() => actions.useJailCard(id)}>
            Use card
          </Button>
        )}
        {legal.canEndTurn && (
          <Button variant={legal.canRoll ? 'secondary' : 'primary'} size="lg" iconRight="arrowRight" onClick={() => actions.endTurn(id)}>
            End turn
          </Button>
        )}
      </div>
    </div>
  );
}

/** Always-available management buttons for the controlled seat. */
export function ManageTradeRow({ code, legal }: { code: string; legal: LegalActions }) {
  const g = useGame(code);
  const ui = useGameUi();
  const owns = g.game ? ownedSpaces(g.game, legal.player).length : 0;
  const manageable = legal.buildable.length + legal.sellable.length + legal.mortgageable.length + legal.unmortgageable.length;
  if (!owns && !legal.canProposeTrade) return null;
  return (
    <div className={styles.secondary}>
      {owns > 0 && (
        <Button size="sm" variant="soft" icon="house" onClick={() => ui.open({ kind: 'manage' })} disabled={manageable === 0 && !owns}>
          Manage
          {legal.buildable.length > 0 && <span className={styles.dot} aria-label="can build" />}
        </Button>
      )}
      {legal.canProposeTrade && (
        <Button size="sm" variant="soft" icon="trade" onClick={() => ui.open({ kind: 'trade' })}>
          Trade
        </Button>
      )}
    </div>
  );
}
