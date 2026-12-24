import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_RULES, RULE_DEFINITIONS, type HouseRules, type RuleDefinition } from '@monopoly/engine';
import type { RoomCode } from '@monopoly/protocol';
import { formatRuleValue, groupRules, ruleDiffs, rulesOverrides, type RuleDiff, type RuleGroup } from '../rules';
import { useCoreStore } from '../store';
import { useActions } from './useActions';

/** How long a room editor waits after the last keystroke before sending room:updateRules. */
export const ROOM_RULES_DEBOUNCE_MS = 400;

/** Rules the server refuses to change once a game exists (RuleDefinition.lockedDuringGame). */
const LOCKED_DURING_GAME = new Set<keyof HouseRules>(RULE_DEFINITIONS.filter((d) => d.lockedDuringGame).map((d) => d.key));
const NOTHING_LOCKED = new Set<keyof HouseRules>();

export interface RulesEditor {
  rules: HouseRules;
  /** Visible rule definitions grouped by category (visibleWhen applied). */
  groups: RuleGroup[];
  /** Rules that differ from the official defaults. */
  diffs: RuleDiff[];
  isOfficial: boolean;
  readOnly: boolean;
  /**
   * The rule can't change any more (lockedDuringGame and the game has started). Render it disabled
   * with a short "Locked once the game starts" note; set/input/reset ignore it.
   */
  isLocked(key: keyof HouseRules): boolean;
  /**
   * Increments whenever the server refused a change and the editor reverted to the server's values.
   * Inputs that keep their own text (number fields) should drop it and show `rules` again.
   */
  revision: number;
  /** Commit a value now (toggles, selects, stepper buttons, number field blur/Enter). */
  set<K extends keyof HouseRules>(key: K, value: HouseRules[K]): void;
  /**
   * Live value while the user is typing in a number field. `rules` reflects it immediately; room
   * editors send it after a short debounce (a later `set` sends it at once).
   */
  input<K extends keyof HouseRules>(key: K, value: HouseRules[K]): void;
  /** Restore one rule (or all unlocked ones, without a key) to the official default. */
  reset(key?: keyof HouseRules): void;
  isChanged(key: keyof HouseRules): boolean;
  /** Display value, e.g. "$1,500", "On", "Jackpot of taxes and fees". */
  format(def: RuleDefinition): string;
  /** Only the overridden keys (what room:create wants). */
  overrides: Partial<HouseRules>;
}

interface EditorOps {
  apply(patch: Partial<HouseRules>): void;
  applyLive?(patch: Partial<HouseRules>): void;
  /** Send anything still waiting for the debounce. */
  flush?(): void;
}

function buildEditor(rules: HouseRules, readOnly: boolean, ops: EditorOps, locked = NOTHING_LOCKED, revision = 0): RulesEditor {
  const diffs = ruleDiffs(rules);
  const blocked = (key: keyof HouseRules) => readOnly || locked.has(key);
  return {
    rules,
    groups: groupRules(rules),
    diffs,
    isOfficial: diffs.length === 0,
    readOnly,
    isLocked: (key) => locked.has(key),
    revision,
    set: (key, value) => {
      if (blocked(key)) return;
      if (rules[key] !== value) ops.apply({ [key]: value } as Partial<HouseRules>);
      else ops.flush?.();
    },
    input: (key, value) => {
      if (blocked(key) || rules[key] === value) return;
      (ops.applyLive ?? ops.apply)({ [key]: value } as Partial<HouseRules>);
    },
    reset: (key) => {
      if (readOnly) return;
      if (key) {
        if (!locked.has(key)) ops.apply({ [key]: DEFAULT_RULES[key] } as Partial<HouseRules>);
        return;
      }
      const patch: Partial<HouseRules> = { ...DEFAULT_RULES };
      for (const k of locked) delete patch[k];
      ops.apply(patch);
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
  return useMemo(() => buildEditor(rules, false, { apply }), [rules, apply]);
}

/**
 * Rule editor bound to a room. Editable only by the host, in the lobby or while paused; rules marked
 * lockedDuringGame are locked once the game has started. Changes show immediately (optimistically)
 * and are sent with room:updateRules: at once for `set`, after ROOM_RULES_DEBOUNCE_MS of no typing
 * for `input`. If the server refuses, the editor falls back to the room's actual rules.
 */
export function useRoomRules(code: RoomCode): RulesEditor | null {
  const room = useCoreStore((s) => s.rooms[code] ?? null);
  const clientId = useCoreStore((s) => s.clientId);
  const actions = useActions(code);
  /** Sent or about-to-be-sent values, shown until the server has answered. */
  const [pending, setPending] = useState<Partial<HouseRules>>({});
  const [revision, setRevision] = useState(0);
  const queued = useRef<Partial<HouseRules>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const patch = queued.current;
    if (Object.keys(patch).length === 0) return;
    queued.current = {};
    void actions.updateRules(patch).then((res) => {
      setPending((p) => {
        const next = { ...p };
        for (const key of Object.keys(patch) as (keyof HouseRules)[]) if (next[key] === patch[key]) delete next[key];
        return next;
      });
      if (!res.ok) setRevision((r) => r + 1);
    });
  }, [actions]);

  const enqueue = useCallback(
    (patch: Partial<HouseRules>, debounce: boolean) => {
      queued.current = { ...queued.current, ...patch };
      setPending((p) => ({ ...p, ...patch }));
      clearTimeout(timer.current);
      if (debounce) timer.current = setTimeout(flush, ROOM_RULES_DEBOUNCE_MS);
      else flush();
    },
    [flush],
  );

  useEffect(() => flush, [flush]);

  return useMemo(() => {
    if (!room) return null;
    const editable = room.hostClientId === clientId && (room.status === 'lobby' || !!room.paused);
    const rules = editable ? { ...room.rules, ...pending } : room.rules;
    const locked = room.status === 'lobby' ? NOTHING_LOCKED : LOCKED_DURING_GAME;
    return buildEditor(
      rules,
      !editable,
      {
        apply: (patch) => enqueue(patch, false),
        applyLive: (patch) => enqueue(patch, true),
        flush,
      },
      locked,
      revision,
    );
  }, [room, clientId, pending, enqueue, flush, revision]);
}
