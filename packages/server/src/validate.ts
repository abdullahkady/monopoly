import type { GameAction, TokenId, TradeOfferSide } from '@monopoly/engine';
import type { SeatAssignTarget } from '@monopoly/protocol';
import { TOKENS } from '@monopoly/protocol';

/** An error whose message is safe to show to the client. */
export class UserError extends Error {}

export const NAME_MAX = 24;
export const ROOM_NAME_MAX = 40;
/** Room code alphabet: uppercase letters without the ambiguous I, L and O. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{5}$`);
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const TOKEN_IDS = new Set<string>(TOKENS.map((t) => t.id));
/** Control, private-use, unassigned and lone-surrogate code points, plus bidi overrides. */
const UNPRINTABLE = /[\p{Cc}\p{Co}\p{Cn}\p{Cs}\u202A-\u202E\u2066-\u2069\u200B\u2028\u2029\uFEFF]/gu;

export type Obj = Record<string, unknown>;

export function obj(v: unknown, what = 'payload'): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new UserError(`Invalid ${what}`);
  return v as Obj;
}

export function str(v: unknown, what: string, max = 200): string {
  if (typeof v !== 'string' || v.length > max) throw new UserError(`Invalid ${what}`);
  return v;
}

export function bool(v: unknown, what: string): boolean {
  if (typeof v !== 'boolean') throw new UserError(`Invalid ${what}`);
  return v;
}

export function int(v: unknown, what: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new UserError(`Invalid ${what}`);
  return v;
}

/** Strip unprintable characters, collapse whitespace, and clamp to `max` code points. */
export function sanitizeName(v: unknown, max = NAME_MAX): string {
  if (typeof v !== 'string') return '';
  const cleaned = v.slice(0, 500).normalize('NFC').replace(UNPRINTABLE, '').replace(/\s+/gu, ' ').trim();
  return Array.from(cleaned).slice(0, max).join('').trim();
}

export function requiredName(v: unknown, what: string, max = NAME_MAX): string {
  const name = sanitizeName(v, max);
  if (!name) throw new UserError(`${what} is required`);
  return name;
}

export function roomCode(v: unknown): string {
  const code = typeof v === 'string' ? v.trim().toUpperCase() : '';
  if (!CODE_RE.test(code)) throw new UserError('Invalid room code');
  return code;
}

export function id(v: unknown, what: string): string {
  if (typeof v !== 'string' || !ID_RE.test(v)) throw new UserError(`Invalid ${what}`);
  return v;
}

export function token(v: unknown): TokenId {
  if (typeof v !== 'string' || !TOKEN_IDS.has(v)) throw new UserError('Invalid token');
  return v as TokenId;
}

export function color(v: unknown): string {
  if (typeof v !== 'string' || !COLOR_RE.test(v)) throw new UserError('Invalid color');
  return v.toLowerCase();
}

export function assignTarget(v: unknown): SeatAssignTarget {
  const o = obj(v, 'target');
  switch (o.kind) {
    case 'me':
    case 'bot':
    case 'vacant':
      return { kind: o.kind };
    case 'client':
      return { kind: 'client', clientId: id(o.clientId, 'client id') };
    default:
      throw new UserError('Invalid target');
  }
}

const SPACE_MAX = 39;
const MONEY_MAX = 1_000_000;

function tradeSide(v: unknown): TradeOfferSide {
  const o = obj(v, 'trade');
  const props = o.properties;
  if (!Array.isArray(props) || props.length > 28) throw new UserError('Invalid trade properties');
  return {
    cash: int(o.cash, 'trade cash', 0, MONEY_MAX),
    properties: props.map((p) => int(p, 'trade property', 0, SPACE_MAX)),
    jailCards: int(o.jailCards, 'trade jail cards', 0, 2),
  };
}

/** Rebuild a GameAction from untrusted input, keeping only known fields. System actions are rejected. */
export function gameAction(v: unknown): GameAction {
  const o = obj(v, 'action');
  const space = () => int(o.space, 'space', 0, SPACE_MAX);
  const tradeId = () => id(o.tradeId, 'trade id');
  switch (o.type) {
    case 'ROLL_DICE':
    case 'BUY_PROPERTY':
    case 'DECLINE_PROPERTY':
    case 'PAY_JAIL_FINE':
    case 'USE_JAIL_CARD':
    case 'AUCTION_PASS':
    case 'PAY_DEBT':
    case 'DECLARE_BANKRUPTCY':
    case 'END_TURN':
    case 'RESIGN':
      return { type: o.type };
    case 'CHOOSE_INCOME_TAX':
      if (o.option !== 'flat' && o.option !== 'percent') throw new UserError('Invalid tax option');
      return { type: o.type, option: o.option };
    case 'AUCTION_BID':
      return { type: o.type, amount: int(o.amount, 'bid', 0, MONEY_MAX) };
    case 'BUILD_HOUSE':
    case 'SELL_HOUSE':
    case 'MORTGAGE':
    case 'UNMORTGAGE':
      return { type: o.type, space: space() };
    case 'PROPOSE_TRADE':
      return { type: o.type, to: id(o.to, 'trade recipient'), give: tradeSide(o.give), receive: tradeSide(o.receive) };
    case 'ACCEPT_TRADE':
    case 'REJECT_TRADE':
    case 'CANCEL_TRADE':
      return { type: o.type, tradeId: tradeId() };
    case 'RESOLVE_MORTGAGED_PROPERTY':
      return { type: o.type, space: space(), unmortgage: bool(o.unmortgage, 'unmortgage') };
    default:
      throw new UserError('Unknown action');
  }
}
