import { useEffect, useRef, useState } from 'react';
import type { GameEvent, PlayerId, SpaceIndex } from '@monopoly/engine';
import type { RoomCode } from '@monopoly/protocol';
import { BOARD_SIZE } from '../boardLayout';
import { useCoreStore } from '../store';
import { useLiveEvents } from './useLiveEvents';
import { useReducedMotion } from './usePreferences';

type MovedEvent = Extract<GameEvent, { type: 'MOVED' }>;

export interface AnimatedPositions {
  /** Where each token should be drawn right now. */
  positions: Record<PlayerId, SpaceIndex>;
  /** Player whose token is walking, if any. */
  moving: PlayerId | null;
  /** Mode of the current move ('walk' / 'back' step space by space, 'teleport' jumps). */
  mode: MovedEvent['mode'] | null;
}

export interface AnimatedPositionsOptions {
  /** Time per space when walking. Shortened automatically when moves queue up. */
  stepMs?: number;
  /** Wait before the first step of a move that follows a dice roll (let the dice land). */
  afterRollDelayMs?: number;
  /** Pause after a teleport. */
  teleportMs?: number;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Token positions that walk space-by-space following live MOVED events, then settle on the real
 * positions. Call it once per board (each call runs its own animation).
 */
export function useAnimatedPositions(code: RoomCode, opts: AnimatedPositionsOptions = {}): AnimatedPositions {
  const { stepMs = 170, afterRollDelayMs = 650, teleportMs = 350 } = opts;
  const players = useCoreStore((s) => s.rooms[code]?.game?.players);
  const reduced = useReducedMotion();

  const actual = useRef<Record<PlayerId, SpaceIndex>>({});
  actual.current = Object.fromEntries((players ?? []).map((p) => [p.id, p.position]));
  const actualKey = (players ?? []).map((p) => `${p.id}:${p.position}`).join('|');

  const [positions, setPositions] = useState<Record<PlayerId, SpaceIndex>>(() => ({ ...actual.current }));
  const [moving, setMoving] = useState<{ player: PlayerId; mode: MovedEvent['mode'] } | null>(null);
  const queue = useRef<{ event: MovedEvent; afterRoll: boolean }[]>([]);
  const running = useRef(false);
  const alive = useRef(true);
  const lastWasRoll = useRef(false);
  const optsRef = useRef({ stepMs, afterRollDelayMs, teleportMs, reduced });
  optsRef.current = { stepMs, afterRollDelayMs, teleportMs, reduced };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = async () => {
    running.current = true;
    while (queue.current.length && alive.current) {
      const { event, afterRoll } = queue.current.shift()!;
      const o = optsRef.current;
      setMoving({ player: event.player, mode: event.mode });
      if (o.reduced || event.mode === 'teleport') {
        setPositions((p) => ({ ...p, [event.player]: event.to }));
        await sleep(o.reduced ? 0 : o.teleportMs);
        continue;
      }
      if (afterRoll) await sleep(o.afterRollDelayMs);
      // Catch up faster when several moves are waiting (fast bots).
      const step = Math.max(50, o.stepMs / (1 + queue.current.length));
      const dir = event.mode === 'back' ? -1 : 1;
      let cur = event.from;
      setPositions((p) => ({ ...p, [event.player]: cur }));
      for (let guard = 0; cur !== event.to && guard < BOARD_SIZE && alive.current; guard++) {
        await sleep(step);
        cur = (cur + dir + BOARD_SIZE) % BOARD_SIZE;
        const at = cur;
        setPositions((p) => ({ ...p, [event.player]: at }));
      }
      await sleep(step);
    }
    running.current = false;
    if (alive.current) {
      setMoving(null);
      setPositions({ ...actual.current });
    }
  };

  useLiveEvents(code, (e) => {
    if (e.type === 'DICE_ROLLED') lastWasRoll.current = true;
    if (e.type !== 'MOVED') return;
    queue.current.push({ event: e, afterRoll: lastWasRoll.current });
    lastWasRoll.current = false;
  });

  useEffect(() => {
    if (queue.current.length && !running.current) void run();
    else if (!running.current) setPositions({ ...actual.current });
    // run() reads everything through refs, so only a position change needs to retrigger this.
  }, [actualKey]);

  return { positions, moving: moving?.player ?? null, mode: moving?.mode ?? null };
}
