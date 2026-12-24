import { useCallback, useMemo, useState } from 'react';
import { DEFAULT_RULES, type HouseRules, type RuleDefinition } from '@monopoly/engine';
import type { RoomCode } from '@monopoly/protocol';
import { formatRuleValue, groupRules, ruleDiffs, rulesOverrides, type RuleDiff, type RuleGroup } from '../rules';
import { useCoreStore } from '../store';
import { useActions } from './useActions';

export interface RulesEditor {
  rules: HouseRules;
  /** Visible rule definitions grouped by category (visibleWhen applied). */
  groups: RuleGroup[];
  /** Rules that differ from the official defaults. */
  diffs: RuleDiff[];
  isOfficial: boolean;
  readOnly: boolean;
  set<K extends keyof HouseRules>(key: K, value: HouseRules[K]): void;
  /** Restore one rule (or all, without a key) to the official default. */
  reset(key?: keyof HouseRules): void;
  isChanged(key: keyof HouseRules): boolean;
  /** Display value, e.g. "$1,500", "On", "Jackpot of taxes and fees". */
  format(def: RuleDefinition): string;
  /** Only the overridden keys (what room:create wants). */
  overrides: Partial<HouseRules>;
}

function buildEditor(
  rules: HouseRules,
  readOnly: boolean,
  apply: (patch: Partial<HouseRules>) => void,
): RulesEditor {
  const diffs = ruleDiffs(rules);
  return {
    rules,
    groups: groupRules(rules),
    diffs,
    isOfficial: diffs.length === 0,
    readOnly,
    set: (key, value) => {
      if (!readOnly && rules[key] !== value) apply({ [key]: value } as Partial<HouseRules>);
    },
    reset: (key) => {
      if (readOnly) return;
      if (key) apply({ [key]: DEFAULT_RULES[key] } as Partial<HouseRules>);
      else apply({ ...DEFAULT_RULES });
    },
    isChanged: (key) => rules[key] !== DEFAULT_RULES[key],
    format: (def) => formatRuleValue(def, rules[def.key]),
    overrides: rulesOverrides(rules),
  };
}

/** Rule editor over local state, e.g. the create-room form. Starts from the official rules. */
export function useRulesDraft(initial: Partial<HouseRules> = {}): RulesEditor {
  const [rules, setRules] = useState<HouseRules>(() => ({ ...DEFAULT_RULES, ...initial }));
  const apply = useCallback((patch: Partial<HouseRules>) => setRules((r) => ({ ...r, ...patch })), []);
  return useMemo(() => buildEditor(rules, false, apply), [rules, apply]);
}

/**
 * Rule editor bound to a room. Editable only by the host, in the lobby or while paused;
 * every change is sent with room:updateRules (commit number fields on blur, not per keystroke).
 */
export function useRoomRules(code: RoomCode): RulesEditor | null {
  const room = useCoreStore((s) => s.rooms[code] ?? null);
  const clientId = useCoreStore((s) => s.clientId);
  const actions = useActions(code);
  return useMemo(() => {
    if (!room) return null;
    const editable = room.hostClientId === clientId && (room.status === 'lobby' || !!room.paused);
    return buildEditor(room.rules, !editable, (patch) => void actions.updateRules(patch));
  }, [room, clientId, actions]);
}
