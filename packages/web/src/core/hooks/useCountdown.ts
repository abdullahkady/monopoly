import { useEffect, useState } from 'react';
import type { RoomCode } from '@monopoly/protocol';
import { useCoreStore } from '../store';

export interface Countdown {
  /** Whether there is a deadline at all. */
  active: boolean;
  remainingMs: number;
  /** Whole seconds left, rounded up (for display). */
  seconds: number;
  expired: boolean;
}

const INACTIVE: Countdown = { active: false, remainingMs: 0, seconds: 0, expired: false };

function useTicker(enabled: boolean, ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [enabled, ms]);
  return now;
}

/**
 * Counts down to a deadline expressed in *server* time. `skewMs` = serverNow - Date.now() at the
 * snapshot (see RoomClock), so timers are right even when the device clock is off.
 */
export function useCountdown(deadline: number | null | undefined, skewMs = 0, opts: { paused?: boolean } = {}): Countdown {
  const active = deadline != null;
  const now = useTicker(active && !opts.paused, 250);
  if (!active) return INACTIVE;
  const remainingMs = Math.max(0, deadline - (now + skewMs));
  return { active, remainingMs, seconds: Math.ceil(remainingMs / 1000), expired: remainingMs <= 0 };
}

export interface RoomTimers {
  /** Per-decision timer (turnTimerSeconds rule). `totalMs` lets themes draw a progress ring. */
  decision: Countdown & { totalMs: number };
  /** Remaining game time (gameTimeLimitMinutes rule); frozen while paused. */
  timeLimit: Countdown;
}

/** Both room timers, skew-corrected and pause-aware. */
export function useRoomTimers(code: RoomCode): RoomTimers {
  const room = useCoreStore((s) => s.rooms[code] ?? null);
  const clock = useCoreStore((s) => s.clocks[code]);
  const paused = !!room?.paused || room?.status !== 'playing';
  const decision = useCountdown(paused ? null : room?.decisionDeadline, clock?.skewMs ?? 0);
  // timeLimitRemainingMs is a duration at snapshot time; turn it into a local deadline.
  const limitDeadline =
    room?.timeLimitRemainingMs != null && clock ? clock.receivedAt + room.timeLimitRemainingMs : null;
  const limitTicking = useCountdown(limitDeadline, 0, { paused });
  const timeLimit: Countdown =
    paused && room?.timeLimitRemainingMs != null
      ? {
          active: true,
          remainingMs: room.timeLimitRemainingMs,
          seconds: Math.ceil(room.timeLimitRemainingMs / 1000),
          expired: room.timeLimitRemainingMs <= 0,
        }
      : limitTicking;
  return {
    decision: { ...decision, totalMs: (room?.rules.turnTimerSeconds ?? 0) * 1000 },
    timeLimit,
  };
}
