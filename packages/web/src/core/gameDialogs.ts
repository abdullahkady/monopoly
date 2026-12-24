import { BOARD, type GameStateView, type HouseRules, type LegalActions, type Player, type PlayerId, type SpaceIndex } from '@monopoly/engine';
import type { PauseInfo, RoomMember, RoomSnapshot, Seat } from '@monopoly/protocol';
import { buildingSellValue, groupSpaces, ownableSpace, unmortgageCost } from './board';
import { formatMoney, formatRelativeTime, joinNames } from './format';
import { currentRent, ownsFullGroup, utilityMultiplier } from './selectors';

/** What happens on a non-ownable space, for its info sheet. */
export function describeSpace(
  kind: string,
  rules: Pick<HouseRules, 'goSalary' | 'incomeTaxAmount' | 'luxuryTaxAmount' | 'jailFine' | 'freeParking'>,
): string {
  switch (kind) {
    case 'go':
      return `Collect ${formatMoney(rules.goSalary)} salary every time you pass GO.`;
    case 'jail':
      return `Just visiting — or stuck inside. Get out by rolling doubles, paying ${formatMoney(rules.jailFine)}, or using a Get Out of Jail Free card.`;
    case 'freeParking':
      return rules.freeParking === 'pot' ? 'House rule: collect the jackpot of taxes and fees!' : 'A free resting place. Nothing happens here.';
    case 'goToJail':
      return 'Go directly to Jail. Do not pass GO, do not collect salary.';
    case 'chance':
      return 'Draw a Chance card and follow its instructions.';
    case 'communityChest':
      return 'Draw a Community Chest card and follow its instructions.';
    case 'incomeTax':
      return `Pay ${formatMoney(rules.incomeTaxAmount)} to the bank.`;
    case 'luxuryTax':
      return `Pay ${formatMoney(rules.luxuryTaxAmount)} to the bank.`;
    default:
      return '';
  }
}

/** "Rent $50", "Rent 4× dice", "No rent (mortgaged)" for an owned property ('' when unowned). */
export function rentStatus(game: GameStateView, index: SpaceIndex): string {
  if (game.properties[index]?.mortgaged) return 'No rent (mortgaged)';
  const mult = utilityMultiplier(game, index);
  if (mult) return `Rent ${mult}× dice`;
  const rent = currentRent(game, index);
  return rent !== null ? `Rent ${formatMoney(rent)}` : '';
}

/** Which rent row of an owned property's title deed applies: owner's railroads / utilities / full colour group. */
export function titleDeedContext(game: GameStateView, index: SpaceIndex, owner: PlayerId | null | undefined) {
  const space = BOARD[index];
  const countOwned = (key: 'railroad' | 'utility') => groupSpaces(key).filter((i) => game.properties[i]?.owner === owner).length;
  return {
    ownerRailroads: space?.kind === 'railroad' && owner ? countOwned('railroad') : 0,
    ownerUtilities: space?.kind === 'utility' && owner ? countOwned('utility') : 0,
    fullGroup: space?.kind === 'street' && !!owner && ownsFullGroup(game, owner, space.group),
    doubleRent: game.rules.doubleRentOnUnimprovedMonopoly,
  };
}

export type PropertyActionKind = 'build' | 'sell' | 'mortgage' | 'unmortgage';

/** Legal build / sell / mortgage / unmortgage moves on one property, with their button labels. */
export function propertyActionOptions(game: GameStateView, legal: LegalActions, index: SpaceIndex): { kind: PropertyActionKind; label: string }[] {
  const space = ownableSpace(index);
  if (!space) return [];
  const options: { kind: PropertyActionKind; label: string }[] = [];
  if (legal.buildable.includes(index)) {
    const houses = game.properties[index]?.houses ?? 0;
    const cost = space.kind === 'street' ? ` ${formatMoney(space.houseCost)}` : '';
    options.push({ kind: 'build', label: `${houses === 4 ? 'Hotel' : 'House'}${cost}` });
  }
  if (legal.sellable.includes(index)) options.push({ kind: 'sell', label: `Sell +${formatMoney(buildingSellValue(game, index))}` });
  if (legal.mortgageable.includes(index)) options.push({ kind: 'mortgage', label: `Mortgage +${formatMoney(space.mortgage)}` });
  if (legal.unmortgageable.includes(index)) options.push({ kind: 'unmortgage', label: `Unmortgage −${formatMoney(unmortgageCost(game, index))}` });
  return options;
}

/** Why the game is paused: "Bob lost connection." / "Paused by Ann 2 min ago." / "The game is on hold." */
export function pauseReason(pause: PauseInfo, room: Pick<RoomSnapshot, 'members' | 'serverNow'>, seatName: (id: PlayerId) => string): string {
  if (pause.reason === 'disconnect') return `${joinNames(pause.disconnectedPlayers.map(seatName))} lost connection.`;
  const byName = pause.by ? room.members.find((m) => m.clientId === pause.by)?.displayName : null;
  return byName ? `Paused by ${byName} ${formatRelativeTime(pause.since, room.serverNow)}.` : 'The game is on hold.';
}

/** Seats a paused game needs someone for: my former seats, plus open or disconnected seats still in the game. */
export function seatsNeedingHelp(seats: Seat[], players: Player[], reclaimIds: Set<PlayerId>): Seat[] {
  const bankrupt = new Set(players.filter((p) => p.bankrupt).map((p) => p.id));
  return seats.filter(
    (s) =>
      reclaimIds.has(s.playerId) ||
      (!bankrupt.has(s.playerId) && (s.controller.kind === 'vacant' || (s.controller.kind === 'human' && !s.connected))),
  );
}

/** "Open seat", "Played by the bot", "Disconnected", "Played by Ann". */
export function seatStatus(seat: Seat, members: RoomMember[]): string {
  const c = seat.controller;
  if (c.kind === 'vacant') return 'Open seat';
  if (c.kind === 'bot') return 'Played by the bot';
  if (!seat.connected) return 'Disconnected';
  return `Played by ${members.find((m) => m.clientId === c.clientId)?.displayName ?? 'someone else'}`;
}
