import type { GameEvent, GameStateView, PlayerId, SpaceIndex } from '@monopoly/engine';
import { spaceName } from './board';
import { formatMoney, joinNames } from './format';

export type EventTone = 'neutral' | 'positive' | 'negative' | 'highlight';

/** Semantic icon key; each theme maps it to its own glyph. */
export type EventIcon =
  | 'start'
  | 'turn'
  | 'dice'
  | 'move'
  | 'money'
  | 'property'
  | 'card'
  | 'jail'
  | 'auction'
  | 'build'
  | 'mortgage'
  | 'trade'
  | 'debt'
  | 'bankrupt'
  | 'trophy';

/** Default emoji per event icon (themes may draw their own). */
export const EVENT_ICON_EMOJI: Record<EventIcon, string> = {
  start: '🏁',
  turn: '➡️',
  dice: '🎲',
  move: '👣',
  money: '💵',
  property: '🏠',
  card: '🃏',
  jail: '🚔',
  auction: '🔨',
  build: '🏗️',
  mortgage: '🏦',
  trade: '🤝',
  debt: '⚠️',
  bankrupt: '💥',
  trophy: '🏆',
};

export interface EventLine {
  id: number;
  turn: number;
  type: GameEvent['type'];
  text: string;
  tone: EventTone;
  icon: EventIcon;
  /** Players mentioned, main actor first (for colouring / avatars). */
  players: PlayerId[];
  space?: SpaceIndex;
}

type NameSource = Pick<GameStateView, 'players'> & Partial<Pick<GameStateView, 'trades'>>;

function nameOf(state: NameSource | null, id: PlayerId | null): string {
  if (id === null) return 'the bank';
  return state?.players.find((p) => p.id === id)?.name ?? 'Someone';
}

const JAIL_REASONS = {
  space: 'landed on Go To Jail',
  card: 'drew a Go to Jail card',
  doubles: 'rolled doubles three times',
} as const;

/** Human-readable line for a game event, shared by all themes so wording stays consistent. */
export function formatEvent(event: GameEvent, state: NameSource | null): EventLine {
  const n = (id: PlayerId | null) => nameOf(state, id);
  const base = { id: event.id, turn: event.turn, type: event.type };
  const line = (
    text: string,
    icon: EventIcon,
    players: PlayerId[],
    tone: EventTone = 'neutral',
    space?: SpaceIndex,
  ): EventLine => ({ ...base, text, icon, players, tone, ...(space === undefined ? {} : { space }) });

  switch (event.type) {
    case 'GAME_STARTED':
      return line(`The game has started with ${joinNames(event.players.map(n))}.`, 'start', event.players, 'highlight');
    case 'TURN_STARTED':
      return line(`${n(event.player)}'s turn.`, 'turn', [event.player]);
    case 'DICE_ROLLED': {
      const [a, b] = event.dice;
      return line(
        `${n(event.player)} rolled ${a} + ${b} = ${a + b}${event.isDouble ? ' — doubles!' : '.'}`,
        'dice',
        [event.player],
        event.isDouble ? 'highlight' : 'neutral',
      );
    }
    case 'MOVED': {
      const verb = event.mode === 'back' ? 'went back to' : event.mode === 'teleport' ? 'moved directly to' : 'moved to';
      return line(`${n(event.player)} ${verb} ${spaceName(event.to)}.`, 'move', [event.player], 'neutral', event.to);
    }
    case 'SALARY':
      return line(`${n(event.player)} collected ${formatMoney(event.amount)} salary.`, 'money', [event.player], 'positive');
    case 'PROPERTY_BOUGHT':
      return line(
        `${n(event.player)} bought ${spaceName(event.space)} for ${formatMoney(event.price)}.`,
        'property',
        [event.player],
        'highlight',
        event.space,
      );
    case 'PROPERTY_DECLINED':
      return line(`${n(event.player)} declined to buy ${spaceName(event.space)}.`, 'property', [event.player], 'neutral', event.space);
    case 'RENT_PAID':
      return line(
        `${n(event.from)} paid ${formatMoney(event.amount)} rent to ${n(event.to)} for ${spaceName(event.space)}.`,
        'money',
        [event.from, event.to],
        'negative',
        event.space,
      );
    case 'TAX_PAID':
      return line(
        `${n(event.player)} paid ${formatMoney(event.amount)} ${spaceName(event.space)}.`,
        'money',
        [event.player],
        'negative',
        event.space,
      );
    case 'CARD_DRAWN':
      return line(
        `${n(event.player)} drew ${event.deck === 'chance' ? 'Chance' : 'Community Chest'}: “${event.text}”`,
        'card',
        [event.player],
      );
    case 'MONEY_TRANSFER': {
      const reason = event.reason ? ` (${event.reason})` : '';
      const players = [event.from, event.to].filter((p): p is PlayerId => p !== null);
      if (event.from === null) {
        return line(`${n(event.to)} received ${formatMoney(event.amount)} from the bank${reason}.`, 'money', players, 'positive');
      }
      if (event.to === null) {
        return line(`${n(event.from)} paid ${formatMoney(event.amount)} to the bank${reason}.`, 'money', players, 'negative');
      }
      return line(`${n(event.from)} paid ${n(event.to)} ${formatMoney(event.amount)}${reason}.`, 'money', players);
    }
    case 'FREE_PARKING_COLLECTED':
      return line(
        `${n(event.player)} collected the ${formatMoney(event.amount)} Free Parking jackpot!`,
        'money',
        [event.player],
        'positive',
        20,
      );
    case 'SENT_TO_JAIL':
      return line(`${n(event.player)} ${JAIL_REASONS[event.reason]} and went to Jail.`, 'jail', [event.player], 'negative', 10);
    case 'JAIL_ROLL_FAILED':
      return line(`${n(event.player)} didn't roll doubles (attempt ${event.attempt}).`, 'jail', [event.player]);
    case 'LEFT_JAIL': {
      const how = {
        doubles: 'rolled doubles and got out of Jail',
        fine: 'paid the fine and got out of Jail',
        card: 'used a Get Out of Jail Free card',
        'forced-fine': 'had to pay the fine and leave Jail',
      }[event.method];
      return line(`${n(event.player)} ${how}.`, 'jail', [event.player], 'positive', 10);
    }
    case 'AUCTION_STARTED':
      return line(`${spaceName(event.space)} is up for auction.`, 'auction', [], 'highlight', event.space);
    case 'AUCTION_BID':
      return line(`${n(event.player)} bid ${formatMoney(event.amount)}.`, 'auction', [event.player]);
    case 'AUCTION_PASSED':
      return line(
        event.cantAfford
          ? `${n(event.player)} can't afford to outbid and drops out of the auction.`
          : `${n(event.player)} dropped out of the auction.`,
        'auction',
        [event.player],
      );
    case 'AUCTION_WON':
      return line(
        `${n(event.player)} won ${spaceName(event.space)} for ${formatMoney(event.amount)}.`,
        'auction',
        [event.player],
        'highlight',
        event.space,
      );
    case 'AUCTION_NO_SALE':
      return line(`Nobody bid on ${spaceName(event.space)}; it stays with the bank.`, 'auction', [], 'neutral', event.space);
    case 'HOUSE_BUILT':
      return line(
        event.houses >= 5
          ? `${n(event.player)} built a hotel on ${spaceName(event.space)}.`
          : `${n(event.player)} built a house on ${spaceName(event.space)} (${event.houses} total).`,
        'build',
        [event.player],
        'neutral',
        event.space,
      );
    case 'HOUSE_SOLD':
      return line(
        // 4 houses left means the hotel was just broken back down.
        event.houses === 4
          ? `${n(event.player)} sold the hotel on ${spaceName(event.space)}.`
          : `${n(event.player)} sold a house on ${spaceName(event.space)} (${event.houses} left).`,
        'build',
        [event.player],
        'neutral',
        event.space,
      );
    case 'MORTGAGED':
      return line(
        `${n(event.player)} mortgaged ${spaceName(event.space)} for ${formatMoney(event.amount)}.`,
        'mortgage',
        [event.player],
        'neutral',
        event.space,
      );
    case 'UNMORTGAGED':
      return line(
        `${n(event.player)} paid ${formatMoney(event.amount)} to lift the mortgage on ${spaceName(event.space)}.`,
        'mortgage',
        [event.player],
        'neutral',
        event.space,
      );
    case 'TRADE_PROPOSED':
      return line(`${n(event.from)} offered ${n(event.to)} a trade.`, 'trade', [event.from, event.to]);
    case 'TRADE_ACCEPTED':
    case 'TRADE_REJECTED':
    case 'TRADE_CANCELLED': {
      const trade = state?.trades?.find((t) => t.id === event.tradeId);
      const verb = { TRADE_ACCEPTED: 'accepted', TRADE_REJECTED: 'rejected', TRADE_CANCELLED: 'withdrew' }[event.type];
      if (!trade) return line(`A trade was ${verb === 'withdrew' ? 'withdrawn' : verb}.`, 'trade', []);
      const actor = event.type === 'TRADE_CANCELLED' ? trade.from : trade.to;
      const text =
        event.type === 'TRADE_CANCELLED'
          ? `${n(trade.from)} withdrew their trade offer to ${n(trade.to)}.`
          : `${n(trade.to)} ${verb} ${n(trade.from)}'s trade.`;
      return line(text, 'trade', [actor, actor === trade.from ? trade.to : trade.from], event.type === 'TRADE_ACCEPTED' ? 'highlight' : 'neutral');
    }
    case 'DEBT_INCURRED':
      return line(
        `${n(event.debtor)} owes ${n(event.creditor)} ${formatMoney(event.amount)}${event.reason ? ` (${event.reason})` : ''} and must raise funds.`,
        'debt',
        [event.debtor, ...(event.creditor ? [event.creditor] : [])],
        'negative',
      );
    case 'DEBT_PAID':
      return line(
        `${n(event.debtor)} paid ${formatMoney(event.amount)} to ${n(event.creditor)}.`,
        'debt',
        [event.debtor, ...(event.creditor ? [event.creditor] : [])],
      );
    case 'BANKRUPT':
      return line(
        `${n(event.player)} went bankrupt${event.creditor ? ` to ${n(event.creditor)}` : ''}.`,
        'bankrupt',
        [event.player, ...(event.creditor ? [event.creditor] : [])],
        'negative',
      );
    case 'GAME_OVER': {
      if (!event.winner) return line('The game is over.', 'trophy', [], 'highlight');
      const why = event.reason === 'time-limit' ? "Time's up — " : '';
      const suffix = event.reason === 'time-limit' ? ' with the highest net worth' : '';
      return line(`${why}${n(event.winner)} wins${suffix}!`, 'trophy', [event.winner], 'highlight');
    }
  }
}
