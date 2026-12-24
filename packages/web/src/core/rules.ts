import {
  DEFAULT_RULES,
  RULE_DEFINITIONS,
  type HouseRules,
  type RuleCategory,
  type RuleDefinition,
} from '@monopoly/engine';
import { formatMoney } from './format';

export { DEFAULT_RULES, RULE_DEFINITIONS };
export type { HouseRules, RuleCategory, RuleDefinition };

export interface RuleGroup {
  category: RuleCategory;
  /** Definitions visible for the current rules (visibleWhen applied). */
  rules: RuleDefinition[];
}

/** Visible rule definitions grouped by category, in definition order. */
export function groupRules(rules: HouseRules): RuleGroup[] {
  const groups = new Map<RuleCategory, RuleDefinition[]>();
  for (const def of RULE_DEFINITIONS) {
    if (def.visibleWhen && !def.visibleWhen(rules)) continue;
    const list = groups.get(def.category) ?? [];
    list.push(def);
    groups.set(def.category, list);
  }
  return [...groups.entries()].map(([category, defs]) => ({ category, rules: defs }));
}

export function formatRuleValue(def: RuleDefinition, value: unknown): string {
  if (def.type === 'boolean') return value ? 'On' : 'Off';
  if (def.type === 'select') return def.options.find((o) => o.value === value)?.label ?? String(value);
  const n = Number(value);
  switch (def.unit) {
    case '$':
      return formatMoney(n);
    case '%':
      return `${n}%`;
    case 'min':
      return n === 0 && def.key === 'gameTimeLimitMinutes' ? 'No limit' : `${n} min`;
    case 's':
      return n === 0 && def.key === 'turnTimerSeconds' ? 'Off' : `${n} s`;
    case 'ms':
      return `${(n / 1000).toFixed(1)} s`;
    case 'x':
      return `${Math.round(n * 100)}%`;
    default:
      return String(n);
  }
}

/**
 * The official default for display next to an "official:" / "Reset to official" label. Select option
 * labels may already say "(official)", which would read twice there, so that suffix is dropped.
 */
export function formatOfficialRuleValue(def: RuleDefinition): string {
  return formatRuleValue(def, DEFAULT_RULES[def.key]).replace(/\s*\(official\)\s*$/i, '');
}

export interface RuleDiff {
  def: RuleDefinition;
  value: unknown;
  defaultValue: unknown;
}

/** Rules that differ from the official defaults (only those currently visible). */
export function ruleDiffs(rules: HouseRules): RuleDiff[] {
  return RULE_DEFINITIONS.filter((def) => (!def.visibleWhen || def.visibleWhen(rules)) && rules[def.key] !== DEFAULT_RULES[def.key]).map(
    (def) => ({ def, value: rules[def.key], defaultValue: DEFAULT_RULES[def.key] }),
  );
}

export function isOfficialRules(rules: HouseRules): boolean {
  return ruleDiffs(rules).length === 0;
}

/** Only the keys that differ from the defaults, e.g. for room:create. */
export function rulesOverrides(rules: HouseRules): Partial<HouseRules> {
  const out: Partial<HouseRules> = {};
  for (const def of RULE_DEFINITIONS) {
    if (rules[def.key] !== DEFAULT_RULES[def.key]) (out as Record<string, unknown>)[def.key] = rules[def.key];
  }
  return out;
}

/** Clamp/snap a number input for a numeric rule. */
export function coerceRuleNumber(def: Extract<RuleDefinition, { type: 'number' }>, raw: number): number {
  if (!Number.isFinite(raw)) return DEFAULT_RULES[def.key] as number;
  const clamped = Math.min(def.max, Math.max(def.min, raw));
  const steps = Math.round((clamped - def.min) / def.step);
  // Avoid float noise like 0.30000000000000004.
  return Number((def.min + steps * def.step).toFixed(4));
}
