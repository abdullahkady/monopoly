import { chooseBotAction, getLegalActions, getPlayersToAct } from '@monopoly/engine';
import type { GameAction, GameState, PlayerId } from '@monopoly/engine';
import type { SeatController } from '@monopoly/protocol';

/** Bot actions the game is blocked on, per turn, before the server stops asking the bot and forces a safe action. */
export const MAX_BLOCKING_STEPS_PER_TURN = 1000;
/** Non-blocking bot actions (trade replies, building, mortgaging) allowed per bot per turn. */
export const MAX_FREE_STEPS_PER_TURN = 8;

export interface BotStep {
  playerId: PlayerId;
  action: GameAction;
  /** True if the game is waiting on this player (getPlayersToAct). */
  blocking: boolean;
}

/**
 * Per-room guard against bots looping forever. Counters reset whenever the turn number changes.
 */
export class BotBudget {
  private turn = -1;
  private blockingSteps = 0;
  private freeSteps = new Map<PlayerId, number>();
  /** Bots whose non-blocking action was rejected this turn; not asked again until next turn. */
  private muted = new Set<PlayerId>();
  /** Game version at which even the fallback failed; bots stay idle until the state changes. */
  stuckAtVersion = -1;

  sync(game: GameState): void {
    if (game.turnNumber === this.turn) return;
    this.turn = game.turnNumber;
    this.blockingSteps = 0;
    this.freeSteps.clear();
    this.muted.clear();
  }

  canTakeFreeStep(player: PlayerId): boolean {
    return !this.muted.has(player) && (this.freeSteps.get(player) ?? 0) < MAX_FREE_STEPS_PER_TURN;
  }

  get blockingExhausted(): boolean {
    return this.blockingSteps >= MAX_BLOCKING_STEPS_PER_TURN;
  }

  record(step: BotStep): void {
    if (step.blocking) this.blockingSteps++;
    else this.freeSteps.set(step.playerId, (this.freeSteps.get(step.playerId) ?? 0) + 1);
  }

  mute(player: PlayerId): void {
    this.muted.add(player);
  }
}

/**
 * Next bot action to apply, or null if no bot has anything to do. Bots not blocking the game go first
 * (they answer trades and manage property within their budget), then bots the game is waiting on.
 */
export function nextBotStep(
  game: GameState,
  controllerOf: (player: PlayerId) => SeatController | undefined,
  budget: BotBudget,
): BotStep | null {
  if (game.phase === 'game-over' || budget.stuckAtVersion === game.version) return null;
  budget.sync(game);
  const toAct = new Set(getPlayersToAct(game));
  const bots = game.players.filter((p) => !p.bankrupt && controllerOf(p.id)?.kind === 'bot').map((p) => p.id);

  for (const playerId of bots) {
    if (toAct.has(playerId) || !budget.canTakeFreeStep(playerId)) continue;
    const action = safeChoose(game, playerId);
    if (action) return { playerId, action, blocking: false };
  }
  for (const playerId of bots) {
    if (!toAct.has(playerId)) continue;
    const action = budget.blockingExhausted ? fallbackActions(game, playerId)[0] : safeChoose(game, playerId);
    if (action) return { playerId, action, blocking: true };
    // chooseBotAction must return an action for a blocking player; fall back so the game never stalls.
    const fallback = fallbackActions(game, playerId)[0];
    if (fallback) return { playerId, action: fallback, blocking: true };
  }
  return null;
}

function safeChoose(game: GameState, player: PlayerId): GameAction | null {
  try {
    return chooseBotAction(game, player);
  } catch {
    return null;
  }
}

/** Conservative actions that move the game forward, most preferred first. */
export function fallbackActions(game: GameState, player: PlayerId): GameAction[] {
  let legal;
  try {
    legal = getLegalActions(game, player);
  } catch {
    return [{ type: 'END_TURN' }, { type: 'AUCTION_PASS' }, { type: 'DECLARE_BANKRUPTCY' }, { type: 'RESIGN' }];
  }
  const out: GameAction[] = [];
  if (legal.canPayDebt) out.push({ type: 'PAY_DEBT' });
  if (legal.canAuctionPass) out.push({ type: 'AUCTION_PASS' });
  if (legal.canDecline) out.push({ type: 'DECLINE_PROPERTY' });
  if (legal.canChooseIncomeTax) out.push({ type: 'CHOOSE_INCOME_TAX', option: 'flat' });
  for (const space of legal.mortgageDecisions) out.push({ type: 'RESOLVE_MORTGAGED_PROPERTY', space, unmortgage: false });
  if (legal.canRoll) out.push({ type: 'ROLL_DICE' });
  if (legal.canEndTurn) out.push({ type: 'END_TURN' });
  if (legal.canDeclareBankruptcy) out.push({ type: 'DECLARE_BANKRUPTCY' });
  if (legal.canResign) out.push({ type: 'RESIGN' });
  return out;
}

/**
 * Identifies the decision a player faces, ignoring unrelated state changes (e.g. other players trading),
 * so the decision timer isn't reset by them.
 */
export function decisionKey(game: GameState, players: PlayerId[]): string {
  return JSON.stringify([
    players,
    game.turnNumber,
    game.currentPlayerIndex,
    game.phase,
    game.doublesCount,
    game.extraRollPending,
    game.auction ? [game.auction.space, game.auction.currentBidder, game.auction.highestBid] : null,
    game.debts[0] ? [game.debts[0].debtor, game.debts[0].amount] : null,
    game.mortgageDecisions.length,
  ]);
}
