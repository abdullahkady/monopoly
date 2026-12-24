import type { GameStateView, LegalActions, OwnableSpace, Player, PropertyState, Space, SpaceIndex } from '@monopoly/engine';
import type { RoomCode, Seat } from '@monopoly/protocol';
import { BOARD, isOwnable, mortgageInterest, ownableSpace, propertiesByGroup, unmortgageCost, type PropertyGroupView } from '../board';
import { formatMoney } from '../format';
import { useGameUi } from '../gameUi';
import { describeSpace, propertyActionOptions, rentStatus, titleDeedContext, type PropertyActionKind } from '../gameDialogs';
import { debtGuidance } from '../selectors';
import { useActions, type ActionResult } from './useActions';
import { useGame } from './useGame';
import { useLegal } from './useLegal';

export interface ManageSheetModel {
  /** The seat this device manages for (null: nothing to show). */
  me: Player | null;
  game: GameStateView | null;
  legal: LegalActions | null;
  groups: PropertyGroupView[];
  /** House rule note when building is limited to your own turn. */
  subtitle: string | undefined;
  /** Still short of paying a debt: how much, and to whom. */
  debt: { shortfall: number; to: string } | null;
  openSpace(index: SpaceIndex): void;
}

export function useManageSheetModel(code: RoomCode): ManageSheetModel {
  const g = useGame(code);
  const ui = useGameUi();
  const me = g.controlledPlayer;
  const legal = useLegal(code, me?.id);
  const game = g.game;
  const debt = game && me ? debtGuidance(game, me.id) : null;
  return {
    me,
    game,
    legal,
    groups: game && me ? propertiesByGroup(game, me.id) : [],
    subtitle:
      game?.rules.manageOnlyOnOwnTurn && !legal?.isCurrentPlayer ? 'House rule: you can only build or mortgage on your turn.' : undefined,
    debt: debt && debt.shortfall > 0 ? { shortfall: debt.shortfall, to: debt.creditor?.name ?? 'the bank' } : null,
    openSpace: (index) => ui.open({ kind: 'space', index }),
  };
}

/** Build / sell / mortgage / unmortgage buttons for one property, only the legal ones. */
export function usePropertyActions(
  code: RoomCode,
  game: GameStateView,
  legal: LegalActions,
  index: SpaceIndex,
): { kind: PropertyActionKind; label: string; run(): ActionResult }[] {
  const actions = useActions(code);
  const me = legal.player;
  const run: Record<PropertyActionKind, () => ActionResult> = {
    build: () => actions.build(me, index),
    sell: () => actions.sell(me, index),
    mortgage: () => actions.mortgage(me, index),
    unmortgage: () => actions.unmortgage(me, index),
  };
  return propertyActionOptions(game, legal, index).map((o) => ({ ...o, run: run[o.kind] }));
}

export interface OwnableSpaceInfo {
  space: OwnableSpace;
  property: PropertyState | null;
  owner: Player | null;
  /** Title deed props: which rent row applies. */
  deed: ReturnType<typeof titleDeedContext>;
  /** "Rent $50" etc. when owned. */
  rent: string;
}

export interface SpaceSheetModel {
  open: boolean;
  space: Space | null;
  game: GameStateView | null;
  legal: LegalActions | null;
  /** Title for non-ownable spaces (ownable ones show their title deed). */
  title: string | undefined;
  /** Set for streets, railroads and utilities. */
  ownable: OwnableSpaceInfo | null;
  /** What happens on a non-ownable space. */
  description: string;
  /** Free Parking jackpot when the house rule is on. */
  jackpot: number | null;
  /** Players on the space; `note` marks jail vs visiting on the Jail space. */
  here: { player: Player; note: string }[];
}

export function useSpaceSheetModel(code: RoomCode, index: SpaceIndex | null): SpaceSheetModel {
  const g = useGame(code);
  const legal = useLegal(code, g.controlledSeat?.playerId);
  const game = g.game;
  const space = index === null ? null : (BOARD[index] ?? null);
  const open = index !== null && !!space && !!game;
  const property = space && game ? (game.properties[space.index] ?? null) : null;
  const owner = g.player(property?.owner);
  const ownable =
    open && space && game && isOwnable(space)
      ? { space, property, owner, deed: titleDeedContext(game, space.index, owner?.id), rent: rentStatus(game, space.index) }
      : null;
  return {
    open,
    space,
    game,
    legal,
    title: space && !isOwnable(space) ? space.name : undefined,
    ownable,
    description: open && space && game && !ownable ? describeSpace(space.kind, game.rules) : '',
    jackpot: space?.kind === 'freeParking' && game?.rules.freeParking === 'pot' ? game.freeParkingPot : null,
    here:
      open && space
        ? g.players
            .filter((p) => !p.bankrupt && p.position === space.index)
            .map((p) => ({ player: p, note: space.index === 10 ? (p.inJail ? ' (in jail)' : ' (visiting)') : '' }))
        : [],
  };
}

export interface MortgageDecisionModel {
  open: boolean;
  seat: Seat | null;
  space: OwnableSpace | null;
  property: PropertyState | null;
  doubleRent: boolean;
  /** "You received" / "Alice received". */
  lead: string;
  cost: number;
  canUnmortgage: boolean;
  unmortgageHint: string;
  /** Transfer fee (interest) when keeping it mortgaged; 0 without the house rule. */
  fee: number;
  keepHint: string;
  unmortgage(): ActionResult;
  keep(): ActionResult;
}

/** A seat of mine received a mortgaged property and must decide: lift the mortgage now or keep it. */
export function useMortgageDecisionModel(code: RoomCode): MortgageDecisionModel {
  const g = useGame(code);
  const seat = g.activeSeat;
  const legal = useLegal(code, seat?.playerId);
  const actions = useActions(code);
  const game = g.game;
  const index = legal?.mortgageDecisions[0];
  const space = index === undefined ? null : ownableSpace(index);
  const open = !!seat && !!game && !!space && index !== undefined && !g.paused;
  const cost = open && game && index !== undefined ? unmortgageCost(game, index) : 0;
  const fee = open && game && index !== undefined && game.rules.mortgageTransferFee ? mortgageInterest(game, index) : 0;
  const cash = g.player(seat?.playerId)?.cash ?? 0;
  const resolve = (unmortgage: boolean) => actions.resolveMortgagedProperty(seat!.playerId, index!, unmortgage);
  return {
    open,
    seat,
    space,
    property: game && index !== undefined ? (game.properties[index] ?? null) : null,
    doubleRent: !!game?.rules.doubleRentOnUnimprovedMonopoly,
    lead: g.isHotSeat && seat ? `${seat.name} received` : 'You received',
    cost,
    canUnmortgage: cash >= cost,
    unmortgageHint: cash < cost ? 'Not enough cash' : `Mortgage + ${Math.round((game?.rules.mortgageInterestRate ?? 0) * 100)}% interest`,
    fee,
    keepHint: fee ? `Pay ${formatMoney(fee)} interest now, full price later` : 'Lift it later',
    unmortgage: () => resolve(true),
    keep: () => resolve(false),
  };
}
