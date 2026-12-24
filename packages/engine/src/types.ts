import type { HouseRules } from './rules.js';

export type PlayerId = string;
/** Board position, 0 (GO) .. 39 (Boardwalk), clockwise. */
export type SpaceIndex = number;

// ---------------------------------------------------------------------------
// Static board data (see board.ts)
// ---------------------------------------------------------------------------

export type ColorGroup =
  | 'brown'
  | 'lightBlue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkBlue';

export type SpaceKind =
  | 'go'
  | 'street'
  | 'railroad'
  | 'utility'
  | 'chance'
  | 'communityChest'
  | 'incomeTax'
  | 'luxuryTax'
  | 'jail'
  | 'freeParking'
  | 'goToJail';

export interface SpaceBase {
  index: SpaceIndex;
  name: string;
  kind: SpaceKind;
}

export interface StreetSpace extends SpaceBase {
  kind: 'street';
  group: ColorGroup;
  price: number;
  /** [base, 1 house, 2 houses, 3 houses, 4 houses, hotel] */
  rent: [number, number, number, number, number, number];
  houseCost: number;
  mortgage: number;
}

export interface RailroadSpace extends SpaceBase {
  kind: 'railroad';
  price: number; // 200
  mortgage: number; // 100
}

export interface UtilitySpace extends SpaceBase {
  kind: 'utility';
  price: number; // 150
  mortgage: number; // 75
}

export interface OtherSpace extends SpaceBase {
  kind: Exclude<SpaceKind, 'street' | 'railroad' | 'utility'>;
}

export type Space = StreetSpace | RailroadSpace | UtilitySpace | OtherSpace;
export type OwnableSpace = StreetSpace | RailroadSpace | UtilitySpace;

// ---------------------------------------------------------------------------
// Cards (see cards.ts)
// ---------------------------------------------------------------------------

export type DeckId = 'chance' | 'communityChest';

export type CardEffect =
  | { kind: 'advanceTo'; space: SpaceIndex; collectGo: boolean }
  | { kind: 'advanceToNearest'; target: 'railroad' | 'utility' }
  | { kind: 'moveBack'; spaces: number }
  | { kind: 'collect'; amount: number }
  | { kind: 'pay'; amount: number }
  | { kind: 'collectFromEach'; amount: number }
  | { kind: 'payEach'; amount: number }
  | { kind: 'repairs'; perHouse: number; perHotel: number }
  | { kind: 'goToJail' }
  | { kind: 'getOutOfJailFree' };

export interface Card {
  id: string;
  deck: DeckId;
  text: string;
  effect: CardEffect;
}

export interface DeckState {
  /** Card ids in draw order; index 0 is the next card. Hidden from clients. */
  order: string[];
  /** Get Out of Jail Free card ids currently held by players (removed from `order`). */
  held: string[];
}

// ---------------------------------------------------------------------------
// Dynamic game state
// ---------------------------------------------------------------------------

export type TokenId =
  | 'car'
  | 'dog'
  | 'hat'
  | 'boot'
  | 'ship'
  | 'iron'
  | 'thimble'
  | 'wheelbarrow'
  | 'cat'
  | 'duck';

export interface PlayerSetup {
  id: PlayerId;
  name: string;
  token: TokenId;
  /** Hex colour used for ownership markers. */
  color: string;
}

export interface Player extends PlayerSetup {
  cash: number;
  position: SpaceIndex;
  inJail: boolean;
  /** Number of failed doubles attempts during the current jail stay. */
  jailTurns: number;
  /** Get Out of Jail Free card ids held. */
  jailCards: string[];
  bankrupt: boolean;
  /** Has passed GO at least once (for the noBuyingFirstLap rule). */
  passedGoOnce: boolean;
}

export interface PropertyState {
  owner: PlayerId | null;
  mortgaged: boolean;
  /** 0-4 houses, 5 = hotel. Always 0 for railroads/utilities. */
  houses: number;
}

export interface DiceRoll {
  dice: [number, number];
  total: number;
  isDouble: boolean;
}

export interface AuctionState {
  space: SpaceIndex;
  highestBid: number;
  highestBidder: PlayerId | null;
  /** Players still in the auction, in bidding order. A player leaves by passing. */
  activeBidders: PlayerId[];
  /** Whose turn it is to bid or pass (bids go round in turn order). */
  currentBidder: PlayerId;
  /** Why the auction happened; determines where the turn resumes. */
  reason: 'declined' | 'bankruptcy';
}

export interface TradeOfferSide {
  cash: number;
  properties: SpaceIndex[];
  jailCards: number;
}

export interface TradeOffer {
  id: string;
  from: PlayerId;
  to: PlayerId;
  give: TradeOfferSide;
  receive: TradeOfferSide;
  status: 'open' | 'accepted' | 'rejected' | 'cancelled';
  /** turnNumber when proposed. Set by the engine. */
  proposedTurn?: number;
  /** turnNumber when accepted/rejected/cancelled. Closed trades are kept (most recent 40) as trade history. */
  closedTurn?: number;
}

/** A player owes money they don't have in cash. They must raise funds and PAY_DEBT, or DECLARE_BANKRUPTCY. */
export interface DebtState {
  debtor: PlayerId;
  /** null = the bank. */
  creditor: PlayerId | null;
  amount: number;
  reason: string;
  /** Bank debts that go into the Free Parking pot when paid (freeParking = 'pot': taxes, card fees, jail fines). */
  toFreeParking?: boolean;
}

/**
 * A player received a mortgaged property (trade or bankruptcy) and must choose: unmortgage now
 * (mortgage + interest) or keep it mortgaged (pay interest now if rules.mortgageTransferFee, and the
 * full mortgage + interest again when unmortgaging later). Blocks only that player, not the game.
 */
export interface MortgagedTransferDecision {
  player: PlayerId;
  space: SpaceIndex;
}

export type TurnPhase =
  /** Current player must roll (or, in jail, pay fine / use card / roll for doubles). */
  | 'pre-roll'
  /** Current player landed on an unowned property: BUY_PROPERTY or DECLINE_PROPERTY. */
  | 'awaiting-buy'
  /** Current player landed on Income Tax with incomeTaxMode = 'choice'. */
  | 'awaiting-tax-choice'
  /** An auction is running (see `auction`). */
  | 'auction'
  /** One or more players owe money (see `debts`; debts[0] is being resolved). */
  | 'awaiting-debt'
  /** Current player finished moving; may END_TURN, or ROLL_DICE again after doubles. */
  | 'post-roll'
  | 'game-over';

export interface GameState {
  id: string;
  /** Increments on every successfully applied action. */
  version: number;
  rules: HouseRules;
  /** Players in turn order (bankrupt players remain, flagged). */
  players: Player[];
  currentPlayerIndex: number;
  phase: TurnPhase;
  /** Keyed by space index; only ownable spaces are present. */
  properties: Record<SpaceIndex, PropertyState>;
  bank: { houses: number; hotels: number };
  freeParkingPot: number;
  decks: Record<DeckId, DeckState>;
  lastRoll: DiceRoll | null;
  /** Doubles rolled this turn so far. */
  doublesCount: number;
  /** True if the current player has a pending extra roll from doubles. */
  extraRollPending: boolean;
  auction: AuctionState | null;
  trades: TradeOffer[];
  /** Outstanding debts, resolved in order; debts[0] is active. Non-empty iff phase === 'awaiting-debt'. */
  debts: DebtState[];
  mortgageDecisions: MortgagedTransferDecision[];
  /**
   * The current player's turn step underneath any interruption (debts, auctions). `phase` returns to this
   * once debts and auctions are resolved; equal to `phase` when nothing interrupts. Always set by the engine.
   */
  resumePhase?: 'pre-roll' | 'awaiting-buy' | 'awaiting-tax-choice' | 'post-roll';
  /** Properties of a player bankrupt to the bank, waiting to be auctioned one by one (bankruptcyToBank = 'auction'). */
  auctionQueue?: SpaceIndex[];
  /** 1-based count of turns started. */
  turnNumber: number;
  /** Rolling buffer of the most recent events (max ~300), for logs and rejoin. */
  log: GameEvent[];
  /** Monotonic id for the next event. */
  nextEventId: number;
  winner: PlayerId | null;
  endReason: 'bankruptcy' | 'time-limit' | 'resignation' | null;
  /** ms epoch, provided by the caller of createGame. */
  startedAt: number;
  /** PRNG state (mulberry32 seed). Hidden from clients. All randomness must come from here so the engine stays pure. */
  rngState: number;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export type GameAction =
  | { type: 'ROLL_DICE' }
  | { type: 'BUY_PROPERTY' }
  | { type: 'DECLINE_PROPERTY' }
  | { type: 'CHOOSE_INCOME_TAX'; option: 'flat' | 'percent' }
  | { type: 'PAY_JAIL_FINE' }
  | { type: 'USE_JAIL_CARD' }
  | { type: 'AUCTION_BID'; amount: number }
  | { type: 'AUCTION_PASS' }
  | { type: 'BUILD_HOUSE'; space: SpaceIndex }
  | { type: 'SELL_HOUSE'; space: SpaceIndex }
  | { type: 'MORTGAGE'; space: SpaceIndex }
  | { type: 'UNMORTGAGE'; space: SpaceIndex }
  | { type: 'PROPOSE_TRADE'; to: PlayerId; give: TradeOfferSide; receive: TradeOfferSide }
  | { type: 'ACCEPT_TRADE'; tradeId: string }
  | { type: 'REJECT_TRADE'; tradeId: string }
  | { type: 'CANCEL_TRADE'; tradeId: string }
  | { type: 'RESOLVE_MORTGAGED_PROPERTY'; space: SpaceIndex; unmortgage: boolean }
  | { type: 'PAY_DEBT' }
  | { type: 'DECLARE_BANKRUPTCY' }
  | { type: 'END_TURN' }
  /** Any player may resign at any time; treated as bankruptcy to the bank. */
  | { type: 'RESIGN' };

/** Actions only the server may dispatch (actor = 'system'). */
export type SystemAction =
  | { type: 'END_GAME_TIME_LIMIT' };

export type Actor = PlayerId | 'system';

// ---------------------------------------------------------------------------
// Events (for logs and UI animation)
// ---------------------------------------------------------------------------

type E<T extends string, P> = { id: number; turn: number; type: T } & P;

export type GameEvent =
  | E<'GAME_STARTED', { players: PlayerId[] }>
  | E<'TURN_STARTED', { player: PlayerId }>
  | E<'DICE_ROLLED', { player: PlayerId; dice: [number, number]; isDouble: boolean }>
  | E<'MOVED', { player: PlayerId; from: SpaceIndex; to: SpaceIndex; passedGo: boolean; mode: 'walk' | 'teleport' | 'back' }>
  | E<'SALARY', { player: PlayerId; amount: number }>
  | E<'PROPERTY_BOUGHT', { player: PlayerId; space: SpaceIndex; price: number }>
  | E<'PROPERTY_DECLINED', { player: PlayerId; space: SpaceIndex }>
  | E<'RENT_PAID', { from: PlayerId; to: PlayerId; space: SpaceIndex; amount: number }>
  | E<'TAX_PAID', { player: PlayerId; space: SpaceIndex; amount: number }>
  | E<'CARD_DRAWN', { player: PlayerId; deck: DeckId; cardId: string; text: string }>
  | E<'MONEY_TRANSFER', { from: PlayerId | null; to: PlayerId | null; amount: number; reason: string }>
  | E<'FREE_PARKING_COLLECTED', { player: PlayerId; amount: number }>
  | E<'SENT_TO_JAIL', { player: PlayerId; reason: 'space' | 'card' | 'doubles' }>
  | E<'JAIL_ROLL_FAILED', { player: PlayerId; attempt: number }>
  | E<'LEFT_JAIL', { player: PlayerId; method: 'doubles' | 'fine' | 'card' | 'forced-fine' }>
  | E<'AUCTION_STARTED', { space: SpaceIndex }>
  | E<'AUCTION_BID', { player: PlayerId; amount: number }>
  /** cantAfford: dropped out automatically because their cash can't beat the high bid. */
  | E<'AUCTION_PASSED', { player: PlayerId; cantAfford?: boolean }>
  | E<'AUCTION_WON', { player: PlayerId; space: SpaceIndex; amount: number }>
  | E<'AUCTION_NO_SALE', { space: SpaceIndex }>
  | E<'HOUSE_BUILT', { player: PlayerId; space: SpaceIndex; houses: number }>
  | E<'HOUSE_SOLD', { player: PlayerId; space: SpaceIndex; houses: number }>
  | E<'MORTGAGED', { player: PlayerId; space: SpaceIndex; amount: number }>
  | E<'UNMORTGAGED', { player: PlayerId; space: SpaceIndex; amount: number }>
  | E<'TRADE_PROPOSED', { tradeId: string; from: PlayerId; to: PlayerId }>
  | E<'TRADE_ACCEPTED', { tradeId: string }>
  | E<'TRADE_REJECTED', { tradeId: string }>
  | E<'TRADE_CANCELLED', { tradeId: string }>
  | E<'DEBT_INCURRED', { debtor: PlayerId; creditor: PlayerId | null; amount: number; reason: string }>
  | E<'DEBT_PAID', { debtor: PlayerId; creditor: PlayerId | null; amount: number }>
  | E<'BANKRUPT', { player: PlayerId; creditor: PlayerId | null }>
  | E<'GAME_OVER', { winner: PlayerId | null; reason: 'bankruptcy' | 'time-limit' | 'resignation' }>;

export type GameEventType = GameEvent['type'];

// ---------------------------------------------------------------------------
// Engine API result types
// ---------------------------------------------------------------------------

export type ApplyResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: string };

/** Everything a given player may do right now. Drives both the UI and the bot. */
export interface LegalActions {
  player: PlayerId;
  isCurrentPlayer: boolean;
  canRoll: boolean;
  canBuy: boolean;
  canDecline: boolean;
  /** Price of the property on offer, when canBuy/canDecline. */
  buyPrice: number | null;
  canChooseIncomeTax: { flat: number; percent: number } | null;
  canPayJailFine: boolean;
  canUseJailCard: boolean;
  canEndTurn: boolean;
  /** Minimum legal bid when it's this player's turn to bid, else null. */
  auctionMinBid: number | null;
  canAuctionPass: boolean;
  buildable: SpaceIndex[];
  sellable: SpaceIndex[];
  mortgageable: SpaceIndex[];
  unmortgageable: SpaceIndex[];
  canProposeTrade: boolean;
  /** Spaces this player may include in a trade (owned, no buildings in the colour group). */
  tradeableProperties: SpaceIndex[];
  /** Open trade ids addressed to this player. */
  tradesToRespond: string[];
  /** Open trade ids proposed by this player. */
  tradesToCancel: string[];
  mortgageDecisions: SpaceIndex[];
  canPayDebt: boolean;
  canDeclareBankruptcy: boolean;
  canResign: boolean;
}

/** GameState with hidden information removed, safe to send to clients. */
export type PublicGameState = Omit<GameState, 'rngState' | 'decks'> & {
  decks: Record<DeckId, { remaining: number; held: string[] }>;
};

/** Read-only selectors (getLegalActions, getPlayersToAct, calculateRent, netWorth, ...) accept either form, so the web client can use them. */
export type GameStateView = GameState | PublicGameState;
