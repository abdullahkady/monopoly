import type { PlayerId } from '@monopoly/engine';
import type { ClientId, RoomSnapshot, Seat } from '@monopoly/protocol';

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

/**
 * Why this device may take a seat mid-game (seat:assign { kind: 'me' }):
 * - reclaim: it was my seat (I created and played it) and someone or the bot holds it now;
 * - vacant: nobody controls it;
 * - disconnected: its human is offline;
 * - bot: the bot plays it.
 */
export type SeatTakeoverReason = 'reclaim' | 'vacant' | 'disconnected' | 'bot';

export interface SeatTakeover {
  seat: Seat;
  reason: SeatTakeoverReason;
  /** Default button text, e.g. "Take back your seat", "Play as Rich Uncle Bot". */
  label: string;
  /** Ask this before taking the seat (taking a seat away from the bot), else null. */
  confirm: string | null;
}

export interface SeatTakeoverInput {
  seats: Seat[];
  clientId: ClientId | null;
  status: RoomSnapshot['status'];
  /** Bankrupt players' seats can't be played any more. */
  bankrupt: PlayerId[];
  /**
   * Seats this device has controlled in this room (remembered locally). Bot seats record whoever
   * added them as originalClientId, so only seats I actually played count as reclaimable.
   */
  heldBefore?: PlayerId[];
}

const TAKEOVER_ORDER: Record<SeatTakeoverReason, number> = { reclaim: 0, vacant: 1, disconnected: 2, bot: 3 };

/**
 * Seats of a running game this device can take over, mirroring the server's seat:assign rules
 * (the host may take any seat, but connected humans are never offered). Reclaims first.
 */
export function seatTakeovers(input: SeatTakeoverInput): SeatTakeover[] {
  const { seats, clientId, status } = input;
  if (clientId == null || status !== 'playing') return [];
  const bankrupt = new Set(input.bankrupt);
  const held = input.heldBefore ? new Set(input.heldBefore) : null;
  const out: SeatTakeover[] = [];
  for (const seat of seats) {
    if (bankrupt.has(seat.playerId) || controlsSeat(seat, clientId)) continue;
    const c = seat.controller;
    // Without local memory, a seat I created that the bot plays may just be a bot I added.
    const wasMine = seat.originalClientId === clientId && (held ? held.has(seat.playerId) : c.kind !== 'bot');
    let reason: SeatTakeoverReason | null;
    if (wasMine) reason = 'reclaim';
    else if (c.kind === 'vacant') reason = 'vacant';
    else if (c.kind === 'bot') reason = 'bot';
    else reason = seat.connected ? null : 'disconnected';
    if (!reason) continue;
    out.push({
      seat,
      reason,
      label: reason === 'reclaim' ? 'Take back your seat' : `Play as ${seat.name}`,
      confirm: reason === 'bot' ? `Play as ${seat.name}?` : null,
    });
  }
  return out.sort((a, b) => TAKEOVER_ORDER[a.reason] - TAKEOVER_ORDER[b.reason]);
}
