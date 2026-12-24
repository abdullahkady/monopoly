import { TOKENS } from '@monopoly/protocol';
import type { TokenId } from '@monopoly/engine';

const moneyFormatter = new Intl.NumberFormat('en-US');

/** 1500 → "$1,500", -50 → "-$50". */
export function formatMoney(amount: number): string {
  const abs = moneyFormatter.format(Math.abs(Math.round(amount)));
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

/** Signed money for deltas: +$200 / -$50. */
export function formatMoneyDelta(amount: number): string {
  return amount > 0 ? `+${formatMoney(amount)}` : formatMoney(amount);
}

/** 1 → "1st", 2 → "2nd", 11 → "11th". */
export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "Alice", "Alice and Bob", "Alice, Bob and Carol". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function tokenInfo(token: TokenId): { id: TokenId; label: string; emoji: string } {
  return TOKENS.find((t) => t.id === token) ?? { id: token, label: token, emoji: '●' };
}

export function tokenEmoji(token: TokenId): string {
  return tokenInfo(token).emoji;
}

/** 95000 → "1:35", 3_725_000 → "1:02:05". */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** "just now", "5 min ago", "3 h ago", "2 d ago". */
export function formatRelativeTime(ts: number, now = Date.now()): string {
  const diff = Math.max(0, now - ts);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

/** Normalise user input into a room code (5 uppercase letters), or null. */
export function normalizeRoomCode(input: string): string | null {
  const code = input.trim().toUpperCase().replace(/[^A-Z]/g, '');
  return code.length === 5 ? code : null;
}

/** Initials for avatars: "Alice Smith" → "AS". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? `${parts[0]![0]}${parts[parts.length - 1]![0]}` : name.trim().slice(0, 2)).toUpperCase();
}
