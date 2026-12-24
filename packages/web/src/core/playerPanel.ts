import type { Player, SpaceIndex } from '@monopoly/engine';
import type { Seat } from '@monopoly/protocol';
import { groupColor, groupSpaces, PROPERTY_GROUP_ORDER, type PropertyGroupKey, type PropertyGroupView } from './board';

/** Players still in the game first (seat order), bankrupt ones last. */
export function playerOrder(players: Player[]): Player[] {
  return [...players.filter((p) => !p.bankrupt), ...players.filter((p) => p.bankrupt)];
}

export type BadgeTone = 'neutral' | 'accent' | 'danger' | 'warn' | 'info';

export interface SeatBadge {
  id: 'turn' | 'you' | 'bot' | 'open' | 'offline' | 'jail' | 'bankrupt' | 'jail-cards';
  label: string;
  tone: BadgeTone;
  title?: string;
}

/** Status badges of a player card, in display order. */
export function seatBadges(player: Player, seat: Seat | null, { mine, current }: { mine: boolean; current: boolean }): SeatBadge[] {
  const badges: SeatBadge[] = [];
  if (current && !player.bankrupt) badges.push({ id: 'turn', label: 'Turn', tone: 'accent' });
  if (mine) badges.push({ id: 'you', label: 'You', tone: 'neutral' });
  if (seat?.controller.kind === 'bot') badges.push({ id: 'bot', label: 'Bot', tone: 'info' });
  if (seat?.controller.kind === 'vacant') badges.push({ id: 'open', label: 'Open seat', tone: 'warn' });
  if (seat?.controller.kind === 'human' && !seat.connected) badges.push({ id: 'offline', label: 'Offline', tone: 'danger' });
  if (player.inJail) badges.push({ id: 'jail', label: 'In jail', tone: 'warn' });
  if (player.bankrupt) badges.push({ id: 'bankrupt', label: 'Bankrupt', tone: 'danger' });
  if (player.jailCards.length > 0) {
    badges.push({ id: 'jail-cards', label: `🎟 ${player.jailCards.length}`, tone: 'neutral', title: 'Get Out of Jail Free cards' });
  }
  return badges;
}

export interface OwnershipStripGroup {
  key: PropertyGroupKey;
  color: string;
  pips: { index: SpaceIndex; owned: boolean; mortgaged: boolean }[];
}

/** One pip per ownable space, grouped in board order: which ones a player owns (and has mortgaged). */
export function ownershipStrip(groups: PropertyGroupView[]): OwnershipStripGroup[] {
  return PROPERTY_GROUP_ORDER.map((key) => {
    const owned = groups.find((g) => g.key === key);
    return {
      key,
      color: groupColor(key),
      pips: groupSpaces(key).map((index) => {
        const s = owned?.spaces.find((x) => x.index === index);
        return { index, owned: !!s, mortgaged: !!s?.state.mortgaged };
      }),
    };
  });
}
