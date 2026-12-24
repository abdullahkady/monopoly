import { useMemo } from 'react';
import type { GameAction, HouseRules, PlayerId, SpaceIndex, TokenId, TradeOfferSide } from '@monopoly/engine';
import type { Ack, RoomCode, SeatAssignTarget } from '@monopoly/protocol';
import { request, type RequestName, type RequestPayload, type RequestResult } from '../connection';
import { leaveRoom } from '../roomApi';
import { useCoreStore } from '../store';

export type ActionResult<T = undefined> = Promise<Ack<T>>;

/** GameAction types that carry no payload. */
type SimpleActionType = {
  [A in GameAction as A['type']]: Exclude<keyof A, 'type'> extends never ? A['type'] : never;
}[GameAction['type']];

export interface RoomActions {
  // Room
  leave(): ActionResult;
  updateRules(rules: Partial<HouseRules>): ActionResult;
  start(): ActionResult;
  pause(): ActionResult;
  resume(): ActionResult;
  deleteRoom(): ActionResult;
  // Seats
  addSeat(seat: { name: string; token: TokenId; color: string; bot: boolean }): ActionResult<{ playerId: PlayerId }>;
  updateSeat(playerId: PlayerId, patch: { name?: string; token?: TokenId; color?: string }): ActionResult;
  removeSeat(playerId: PlayerId): ActionResult;
  assignSeat(playerId: PlayerId, to: SeatAssignTarget): ActionResult;
  // Game (acting as `playerId`, which this device must control)
  act(playerId: PlayerId, action: GameAction): ActionResult;
  roll(playerId: PlayerId): ActionResult;
  buy(playerId: PlayerId): ActionResult;
  decline(playerId: PlayerId): ActionResult;
  chooseIncomeTax(playerId: PlayerId, option: 'flat' | 'percent'): ActionResult;
  payJailFine(playerId: PlayerId): ActionResult;
  useJailCard(playerId: PlayerId): ActionResult;
  bid(playerId: PlayerId, amount: number): ActionResult;
  passAuction(playerId: PlayerId): ActionResult;
  build(playerId: PlayerId, space: SpaceIndex): ActionResult;
  sell(playerId: PlayerId, space: SpaceIndex): ActionResult;
  mortgage(playerId: PlayerId, space: SpaceIndex): ActionResult;
  unmortgage(playerId: PlayerId, space: SpaceIndex): ActionResult;
  proposeTrade(playerId: PlayerId, to: PlayerId, give: TradeOfferSide, receive: TradeOfferSide): ActionResult;
  acceptTrade(playerId: PlayerId, tradeId: string): ActionResult;
  rejectTrade(playerId: PlayerId, tradeId: string): ActionResult;
  cancelTrade(playerId: PlayerId, tradeId: string): ActionResult;
  resolveMortgagedProperty(playerId: PlayerId, space: SpaceIndex, unmortgage: boolean): ActionResult;
  payDebt(playerId: PlayerId): ActionResult;
  declareBankruptcy(playerId: PlayerId): ActionResult;
  endTurn(playerId: PlayerId): ActionResult;
  resign(playerId: PlayerId): ActionResult;
}

/** Sends a request and turns failures into a warning toast. */
async function send<E extends RequestName>(event: E, payload: RequestPayload<E>, quiet = false): Promise<Ack<RequestResult<E>>> {
  const res = await request(event, payload);
  if (!res.ok && !quiet) {
    const code = (payload as { code?: RoomCode }).code;
    useCoreStore.getState().pushNotice({ level: 'warn', message: res.error, ...(code ? { code } : {}) });
  }
  return res;
}

/**
 * Typed functions for every protocol call of a room and every GameAction. Game actions carry the
 * current game version as expectedVersion, so a stale double-tap is rejected by the server.
 * Errors are also surfaced as notices; the returned promise never rejects.
 */
export function useActions(code: RoomCode): RoomActions {
  return useMemo(() => {
    const act = (playerId: PlayerId, action: GameAction) => {
      const expectedVersion = useCoreStore.getState().rooms[code]?.game?.version;
      return send('game:action', { code, playerId, action, ...(expectedVersion === undefined ? {} : { expectedVersion }) });
    };
    const simple = (type: SimpleActionType) => (playerId: PlayerId) => act(playerId, { type } as GameAction);

    return {
      leave: () => leaveRoom(code),
      updateRules: (rules) => send('room:updateRules', { code, rules }),
      start: () => send('room:start', { code }),
      pause: () => send('room:pause', { code }),
      resume: () => send('room:resume', { code }),
      deleteRoom: () => send('room:delete', { code }),

      addSeat: (seat) => send('seat:add', { code, ...seat }),
      updateSeat: (playerId, patch) => send('seat:update', { code, playerId, ...patch }),
      removeSeat: (playerId) => send('seat:remove', { code, playerId }),
      assignSeat: (playerId, to) => send('seat:assign', { code, playerId, to }),

      act,
      roll: simple('ROLL_DICE'),
      buy: simple('BUY_PROPERTY'),
      decline: simple('DECLINE_PROPERTY'),
      chooseIncomeTax: (playerId, option) => act(playerId, { type: 'CHOOSE_INCOME_TAX', option }),
      payJailFine: simple('PAY_JAIL_FINE'),
      useJailCard: simple('USE_JAIL_CARD'),
      bid: (playerId, amount) => act(playerId, { type: 'AUCTION_BID', amount }),
      passAuction: simple('AUCTION_PASS'),
      build: (playerId, space) => act(playerId, { type: 'BUILD_HOUSE', space }),
      sell: (playerId, space) => act(playerId, { type: 'SELL_HOUSE', space }),
      mortgage: (playerId, space) => act(playerId, { type: 'MORTGAGE', space }),
      unmortgage: (playerId, space) => act(playerId, { type: 'UNMORTGAGE', space }),
      proposeTrade: (playerId, to, give, receive) => act(playerId, { type: 'PROPOSE_TRADE', to, give, receive }),
      acceptTrade: (playerId, tradeId) => act(playerId, { type: 'ACCEPT_TRADE', tradeId }),
      rejectTrade: (playerId, tradeId) => act(playerId, { type: 'REJECT_TRADE', tradeId }),
      cancelTrade: (playerId, tradeId) => act(playerId, { type: 'CANCEL_TRADE', tradeId }),
      resolveMortgagedProperty: (playerId, space, unmortgage) =>
        act(playerId, { type: 'RESOLVE_MORTGAGED_PROPERTY', space, unmortgage }),
      payDebt: simple('PAY_DEBT'),
      declareBankruptcy: simple('DECLARE_BANKRUPTCY'),
      endTurn: simple('END_TURN'),
      resign: simple('RESIGN'),
    } satisfies RoomActions;
  }, [code]);
}
