import type { PlayerId } from '@monopoly/engine';
import type { ClientId, Seat } from '@monopoly/protocol';

export interface SeatContext {
  /** Seats this device controls (hot-seat: possibly several), in seat order. */
  mySeats: Seat[];
  myPlayerIds: PlayerId[];
  /**
   * The seat of mine the game is blocked on right now (current roller, bidder, debtor, pending
   * mortgage decision). Null when the game waits on someone else. With several of my seats blocked,
   * `viewAs` wins if it is one of them, else the engine's order.
   */
  activeSeat: Seat | null;
  /**
   * The seat the UI acts as for non-blocking things (manage, trade, respond to trades): activeSeat,
   * else the chosen `viewAs`, else my current player, else my first seat still in the game.
   */
  controlledSeat: Seat | null;
  /** True when activeSeat is set: the UI should show that seat's decision. */
  isMyTurn: boolean;
  /** Seats the game is blocked on that this device does not control. */
  waitingOn: Seat[];
  /** This device controls 2+ seats that are still in the game. */
  isHotSeat: boolean;
  /**
   * Hot-seat only: activeSeat changed to a seat the user hasn't confirmed holding the device for.
   * Themes show "Alice's turn — pass the device" and call acknowledgeHandoff(). Never set before the
   * first acknowledgement (useGame acknowledges the first active seat automatically).
   */
  needsHandoff: boolean;
  /** Member without any seat. */
  isSpectator: boolean;
  /** Seats nobody controls (anyone may claim them). */
  vacantSeats: Seat[];
}

export interface SeatContextInput {
  seats: Seat[];
  clientId: ClientId | null;
  /** From engine getPlayersToAct, in engine order. Empty outside a game. */
  playersToAct: PlayerId[];
  currentPlayerId: PlayerId | null;
  bankrupt: PlayerId[];
  viewAs?: PlayerId;
  handoffAck?: PlayerId;
}

export function controlsSeat(seat: Seat, clientId: ClientId | null): boolean {
  return clientId != null && seat.controller.kind === 'human' && seat.controller.clientId === clientId;
}

export function deriveSeatContext(input: SeatContextInput): SeatContext {
  const { seats, clientId, playersToAct, currentPlayerId, viewAs, handoffAck } = input;
  const bankrupt = new Set(input.bankrupt);
  const mySeats = seats.filter((s) => controlsSeat(s, clientId));
  const mine = new Map(mySeats.map((s) => [s.playerId, s]));
  const liveMine = mySeats.filter((s) => !bankrupt.has(s.playerId));

  const myToAct = playersToAct.filter((p) => mine.has(p));
  const activeId = viewAs && myToAct.includes(viewAs) ? viewAs : myToAct[0];
  const activeSeat = activeId ? mine.get(activeId)! : null;

  const viewSeat = viewAs ? liveMine.find((s) => s.playerId === viewAs) : undefined;
  const currentSeat = currentPlayerId ? liveMine.find((s) => s.playerId === currentPlayerId) : undefined;
  const controlledSeat = activeSeat ?? viewSeat ?? currentSeat ?? liveMine[0] ?? mySeats[0] ?? null;

  const bySeatId = new Map(seats.map((s) => [s.playerId, s]));
  const waitingOn = playersToAct.filter((p) => !mine.has(p)).flatMap((p) => bySeatId.get(p) ?? []);

  const isHotSeat = liveMine.length > 1;
  return {
    mySeats,
    myPlayerIds: mySeats.map((s) => s.playerId),
    activeSeat,
    controlledSeat,
    isMyTurn: activeSeat !== null,
    waitingOn,
    isHotSeat,
    needsHandoff: isHotSeat && activeSeat !== null && handoffAck !== undefined && handoffAck !== activeSeat.playerId,
    isSpectator: mySeats.length === 0,
    vacantSeats: seats.filter((s) => s.controller.kind === 'vacant'),
  };
}
