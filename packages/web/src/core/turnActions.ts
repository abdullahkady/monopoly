import type { GameStateView, LegalActions, OwnableSpace, Player, SpaceIndex, TurnPhase } from '@monopoly/engine';
import type { Seat } from '@monopoly/protocol';
import { formatMoney } from './format';
import { debtGuidance, propertyOnOffer } from './selectors';

/** Which decision buttons the turn actions show; when it changes, the rows below them move. */
export function decisionShape(legal: LegalActions | null): string {
  if (!legal) return '';
  return [
    legal.canRoll,
    legal.canEndTurn,
    legal.canBuy || legal.canDecline,
    !!legal.canChooseIncomeTax,
    legal.canPayDebt || legal.canDeclareBankruptcy,
    legal.mortgageDecisions.length > 0,
    legal.canPayJailFine,
    legal.canUseJailCard,
  ]
    .map(Number)
    .join('');
}

export interface ActionBarHeadlineInput {
  finished: boolean;
  paused: boolean;
  isMyTurn: boolean;
  isHotSeat: boolean;
  phase: TurnPhase | undefined;
  winner: Player | null;
  /** The player this device acts as (controlledPlayer). */
  actor: Player | null;
  current: Player | null;
  /** First seat the game is blocked on that this device doesn't control, and its player. */
  waitingSeat: Seat | null;
  waiting: Player | null;
}

export interface ActionBarHeadline {
  title: string;
  subtitle: string | null;
  /** Whose token and colour the bar shows. */
  who: Player | null;
  /** Someone else is deciding (show a spinner next to the title). */
  busy: boolean;
}

/** "Your turn", "Alice is thinking…", "Game paused", ... for the top of the action bar. */
export function actionBarHeadline(i: ActionBarHeadlineInput): ActionBarHeadline {
  const busy = !i.isMyTurn && !!i.waiting && !i.paused && !i.finished;
  if (i.finished) return { title: i.winner ? `${i.winner.name} wins!` : 'Game over', subtitle: null, who: i.winner, busy };
  if (i.paused) return { title: 'Game paused', subtitle: null, who: i.actor, busy };
  if (i.isMyTurn && i.actor) {
    const name = i.actor.name;
    const title = i.phase === 'auction' ? (i.isHotSeat ? `${name} to bid` : 'Your bid') : i.isHotSeat ? `${name}'s turn` : 'Your turn';
    return { title, subtitle: null, who: i.actor, busy };
  }
  if (i.waiting) {
    const seat = i.waitingSeat;
    const title = seat?.controller.kind === 'bot' ? `${i.waiting.name} is thinking…` : `Waiting for ${i.waiting.name}…`;
    let subtitle: string | null = null;
    if (i.current && i.current.id !== i.waiting.id) subtitle = `${i.current.name}'s turn`;
    if (seat && !seat.connected) subtitle = 'Disconnected';
    else if (seat?.controller.kind === 'vacant') subtitle = 'Seat is open — anyone can take it';
    return { title, subtitle, who: i.waiting, busy };
  }
  return { title: 'Watching', subtitle: null, who: i.actor, busy };
}

/** What the seat the game is waiting on has to decide, with the numbers and texts to show. */
export type TurnDecision =
  | {
      kind: 'debt';
      amount: number;
      /** Creditor name, or "the bank". */
      to: string;
      /** How to get out of debt ("Raise $120 more by …"). */
      advice: string;
      canPay: boolean;
      canRaiseCash: boolean;
      canDeclareBankruptcy: boolean;
    }
  /** Bidding happens in the auction sheet. */
  | { kind: 'auction' }
  | { kind: 'mortgage-decisions' }
  | { kind: 'income-tax'; flat: number; percent: number; percentHint: string; cheaper: 'flat' | 'percent' }
  | {
      kind: 'buy';
      offer: { index: SpaceIndex; space: OwnableSpace } | null;
      price: number;
      canBuy: boolean;
      buyHint: string;
      canDecline: boolean;
      declineLabel: string;
      declineHint: string | undefined;
    }
  | {
      kind: 'turn';
      /** "You're in Jail (attempt 2 of 3)." when jail options apply. */
      jailNote: string | null;
      canRoll: boolean;
      rollLabel: string;
      canPayJailFine: boolean;
      jailFine: number;
      canUseJailCard: boolean;
      canEndTurn: boolean;
    };

export function describeTurn(game: GameStateView, legal: LegalActions, player: Player): TurnDecision {
  const debt = debtGuidance(game, player.id);
  if (debt && (legal.canPayDebt || legal.canDeclareBankruptcy)) {
    return {
      kind: 'debt',
      amount: debt.debt.amount,
      to: debt.creditor?.name ?? 'the bank',
      advice:
        debt.shortfall > 0
          ? debt.hopeless
            ? `Even selling everything only raises ${formatMoney(debt.raisable)}.`
            : `Raise ${formatMoney(debt.shortfall)} more by selling buildings, mortgaging or trading.`
          : 'You have enough cash now.',
      canPay: legal.canPayDebt,
      canRaiseCash: debt.shortfall > 0,
      canDeclareBankruptcy: legal.canDeclareBankruptcy,
    };
  }

  if (game.phase === 'auction' && game.auction) return { kind: 'auction' };

  if (legal.mortgageDecisions.length > 0 && !legal.canRoll && !legal.canEndTurn && !legal.canBuy) {
    return { kind: 'mortgage-decisions' };
  }

  if (legal.canChooseIncomeTax) {
    const { flat, percent } = legal.canChooseIncomeTax;
    return {
      kind: 'income-tax',
      flat,
      percent,
      percentHint: `${game.rules.incomeTaxPercent}% of net worth`,
      cheaper: flat <= percent ? 'flat' : 'percent',
    };
  }

  if (legal.canBuy || legal.canDecline) {
    const offer = propertyOnOffer(game);
    const price = legal.buyPrice ?? offer?.space.price ?? 0;
    const auctions = game.rules.auctionsEnabled;
    return {
      kind: 'buy',
      offer,
      price,
      canBuy: legal.canBuy,
      buyHint: legal.canBuy ? `Cash after: ${formatMoney(player.cash - price)}` : 'Not enough cash',
      canDecline: legal.canDecline,
      declineLabel: auctions ? 'Auction' : "Don't buy",
      declineHint: auctions ? 'Everyone can bid' : undefined,
    };
  }

  const inJail = player.inJail && (legal.canPayJailFine || legal.canUseJailCard);
  return {
    kind: 'turn',
    jailNote: inJail ? `You're in Jail (attempt ${player.jailTurns + 1} of ${game.rules.maxJailTurns}).` : null,
    canRoll: legal.canRoll,
    rollLabel: inJail ? 'Roll for doubles' : game.extraRollPending ? 'Roll again' : 'Roll dice',
    canPayJailFine: legal.canPayJailFine,
    jailFine: game.rules.jailFine,
    canUseJailCard: legal.canUseJailCard,
    canEndTurn: legal.canEndTurn,
  };
}
