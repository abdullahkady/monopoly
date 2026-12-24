import { useEffect, useMemo, useRef, useState } from 'react';
import type { DeckId, GameEvent, GameEventType, Player } from '@monopoly/engine';
import type { RoomCode } from '@monopoly/protocol';
import { formatEvent, type EventLine } from '../formatEvent';
import { useCoreStore } from '../store';

const NO_EVENTS: GameEvent[] = [];

/**
 * Calls `handler` once for every game event that arrives live after this hook mounted.
 * Events from the initial (re)join snapshot are never delivered, so nothing replays on reconnect.
 */
export function useLiveEvents(code: RoomCode, handler: (event: GameEvent) => void): void {
  const live = useCoreStore((s) => s.liveEvents[code] ?? NO_EVENTS);
  const gameId = useCoreStore((s) => s.eventGameId[code]);
  const cursor = useRef<number | null>(null);
  const seenGame = useRef(gameId);
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const lastId = live.length ? live[live.length - 1]!.id : -1;
    if (seenGame.current !== gameId) {
      // A new game in the same room: its event ids restart.
      seenGame.current = gameId;
      cursor.current = -1;
    }
    if (cursor.current === null) {
      cursor.current = lastId;
      return;
    }
    const from = cursor.current;
    cursor.current = Math.max(from, lastId);
    for (const e of live) if (e.id > from) handlerRef.current(e);
  }, [live, gameId]);
}

export interface EventFeedOptions {
  limit?: number;
  /** Event types to leave out (e.g. ['TURN_STARTED']). */
  hide?: GameEventType[];
}

/** Human-readable game log, newest first (formatEvent wording shared by all themes). */
export function useEventFeed(code: RoomCode, opts: EventFeedOptions = {}): EventLine[] {
  const game = useCoreStore((s) => s.rooms[code]?.game ?? null);
  const { limit = 150, hide } = opts;
  const hideKey = hide?.join(',') ?? '';
  return useMemo(() => {
    if (!game) return [];
    const hidden = new Set(hideKey ? hideKey.split(',') : []);
    const out: EventLine[] = [];
    for (let i = game.log.length - 1; i >= 0 && out.length < limit; i--) {
      const e = game.log[i]!;
      if (!hidden.has(e.type)) out.push(formatEvent(e, game));
    }
    return out;
  }, [game, limit, hideKey]);
}

export interface DiceView {
  dice: [number, number] | null;
  total: number;
  isDouble: boolean;
  /** Id of the last roll that happened live; changes on every new roll (use as an animation key). */
  rollId: number | null;
  /** True for `rollMs` after a live roll, so themes can tumble the dice. */
  rolling: boolean;
}

/** The dice on the table. */
export function useDice(code: RoomCode, rollMs = 700): DiceView {
  const lastRoll = useCoreStore((s) => s.rooms[code]?.game?.lastRoll ?? null);
  const [rollId, setRollId] = useState<number | null>(null);
  const [rolling, setRolling] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useLiveEvents(code, (e) => {
    if (e.type !== 'DICE_ROLLED') return;
    setRollId(e.id);
    setRolling(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setRolling(false), rollMs);
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    dice: lastRoll?.dice ?? null,
    total: lastRoll?.total ?? 0,
    isDouble: lastRoll?.isDouble ?? false,
    rollId,
    rolling,
  };
}

export interface CardView {
  id: number;
  deck: DeckId;
  text: string;
  player: Player | null;
}

export interface CardRevealView {
  /** A card drawn live that hasn't been dismissed yet (drives the reveal modal). */
  reveal: CardView | null;
  dismiss(): void;
  /** Most recent card drawn this game (for the board centre), live or not. */
  last: CardView | null;
}

/** Chance / Community Chest cards as they are drawn. */
export function useCardReveal(code: RoomCode): CardRevealView {
  const game = useCoreStore((s) => s.rooms[code]?.game ?? null);
  const [reveal, setReveal] = useState<CardView | null>(null);

  useLiveEvents(code, (e) => {
    if (e.type !== 'CARD_DRAWN') return;
    const player = useCoreStore.getState().rooms[code]?.game?.players.find((p) => p.id === e.player) ?? null;
    setReveal({ id: e.id, deck: e.deck, text: e.text, player });
  });

  const last = useMemo<CardView | null>(() => {
    if (!game) return null;
    for (let i = game.log.length - 1; i >= 0; i--) {
      const e = game.log[i]!;
      if (e.type === 'CARD_DRAWN') {
        return { id: e.id, deck: e.deck, text: e.text, player: game.players.find((p) => p.id === e.player) ?? null };
      }
    }
    return null;
  }, [game]);

  return { reveal, dismiss: () => setReveal(null), last };
}
