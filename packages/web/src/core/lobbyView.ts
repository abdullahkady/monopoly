import type { ClientId, RoomSnapshot, RoomSummary, Seat } from '@monopoly/protocol';
import { PERCENT_FORMAT, type NumberFormat } from './numberField';
import type { RulesEditor } from './hooks/useRulesEditor';
import type { BadgeTone } from './playerPanel';
import { formatOfficialRuleValue, type HouseRules, type RuleDefinition } from './rules';

export interface BadgeView {
  label: string;
  tone: BadgeTone;
}

/** Who plays a lobby seat: "Bot", "Open seat", "This device", the member's name, or "Offline". */
export function controllerBadge(seat: Seat, room: Pick<RoomSnapshot, 'members'>, clientId: ClientId | null): BadgeView {
  const c = seat.controller;
  if (c.kind === 'bot') return { label: 'Bot', tone: 'info' };
  if (c.kind === 'vacant') return { label: 'Open seat', tone: 'warn' };
  if (c.clientId === clientId) return { label: 'This device', tone: 'accent' };
  if (!seat.connected) return { label: 'Offline', tone: 'danger' };
  return { label: room.members.find((m) => m.clientId === c.clientId)?.displayName ?? 'Remote', tone: 'neutral' };
}

/** Status badge of a room in the home lists (null when unknown). */
export function roomStatusBadge(status: RoomSummary['status'] | 'unknown', paused?: boolean): BadgeView | null {
  if (paused) return { label: 'Paused', tone: 'warn' };
  if (status === 'playing') return { label: 'Playing', tone: 'accent' };
  if (status === 'finished') return { label: 'Finished', tone: 'neutral' };
  if (status === 'lobby') return { label: 'Lobby', tone: 'info' };
  return null;
}

/** "3 players · 1 open seat" (the theme appends the relative time). */
export function roomPlayersMeta(r: Pick<RoomSummary, 'playerCount' | 'vacantSeats'>): string {
  const players = `${r.playerCount} player${r.playerCount === 1 ? '' : 's'}`;
  return r.vacantSeats > 0 ? `${players} · ${r.vacantSeats} open seat${r.vacantSeats === 1 ? '' : 's'}` : players;
}

/** "Official" or "2 house rules" for a rules editor. */
export function rulesBadge(rules: { isOfficial: boolean; diffs: unknown[] }): BadgeView {
  if (rules.isOfficial) return { label: 'Official', tone: 'accent' };
  const n = rules.diffs.length;
  return { label: `${n} house ${n === 1 ? 'rule' : 'rules'}`, tone: 'warn' };
}

export type RuleControlView =
  | { kind: 'switch' }
  | { kind: 'segmented'; options: { value: string; label: string }[] }
  | { kind: 'select'; options: { value: string; label: string }[] }
  | { kind: 'number'; min: number; max: number; step: number; prefix?: string; suffix?: string; format?: NumberFormat };

export interface RuleField {
  value: HouseRules[keyof HouseRules];
  control: RuleControlView;
  disabled: boolean;
  /** Commit a value (toggles, selects, stepper commits). */
  set(value: unknown): void;
  /** Live value while typing in a number field. */
  input(value: number): void;
  changed: boolean;
  /** Show "Locked once the game starts". */
  locked: boolean;
  /** Show "Reset to official (…)". */
  resettable: boolean;
  officialValue: string;
  reset(): void;
}

/** Everything a rule editor row needs for one rule definition. */
export function ruleField(def: RuleDefinition, editor: RulesEditor): RuleField {
  const isLocked = editor.isLocked(def.key);
  const changed = editor.isChanged(def.key);
  return {
    value: editor.rules[def.key],
    control: ruleControl(def),
    disabled: editor.readOnly || isLocked,
    set: (v) => editor.set(def.key, v as HouseRules[typeof def.key]),
    input: (v) => editor.input(def.key, v as HouseRules[typeof def.key]),
    changed,
    locked: isLocked && !editor.readOnly,
    resettable: changed && !editor.readOnly && !isLocked,
    officialValue: formatOfficialRuleValue(def),
    reset: () => editor.reset(def.key),
  };
}

/** Which control edits a rule: switch, segmented (≤ 2 options, labels without "(official)"), select or number field. */
export function ruleControl(def: RuleDefinition): RuleControlView {
  if (def.type === 'boolean') return { kind: 'switch' };
  if (def.type === 'select') {
    return def.options.length <= 2
      ? { kind: 'segmented', options: def.options.map((o) => ({ value: o.value, label: o.label.replace(/\s*\(.*\)$/, '') })) }
      : { kind: 'select', options: def.options };
  }
  return {
    kind: 'number',
    min: def.min,
    max: def.max,
    step: def.step,
    prefix: def.unit === '$' ? '$' : undefined,
    suffix: def.unit && def.unit !== '$' ? (def.unit === 'x' ? '%' : ` ${def.unit}`) : undefined,
    format: def.unit === 'x' ? PERCENT_FORMAT : undefined,
  };
}
