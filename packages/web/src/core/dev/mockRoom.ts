import {
  applyAction,
  chooseBotAction,
  createGame,
  getPlayersToAct,
  normalizeRules,
  toPublicState,
  type GameEvent,
  type GameState,
  type PlayerId,
} from '@monopoly/engine';
import type { Ack, RoomSnapshot, Seat } from '@monopoly/protocol';
import { registerLocalRoom, type LocalRoomHandler, type RequestName, type RequestPayload } from '../connection';
import { controlsSeat } from '../seats';
import { useCoreStore } from '../store';
import { buildFixtureSnapshot, buildFixtureState, DEV_ROOM_CODE, type DevScenario } from './fixtures';

const DEV_CLIENT = 'dev-local-client';
const BOT_DELAY_MS = 800;

const ok = <T>(data: T): Ack<T> => ({ ok: true, data });
const fail = (error: string): Ack<never> => ({ ok: false, error });

/**
 * An in-browser stand-in for the server for one room (dev only). Runs the real engine, so the
 * whole UI can be exercised offline: every seat not controlled by this device is played by the bot.
 */
export function startMockRoom(scenario: DevScenario): { code: string; stop(): void } {
  const store = useCoreStore.getState();
  const me = store.clientId ?? DEV_CLIENT;
  if (!store.clientId) store.setClientId(me);

  let state: GameState | null = scenario === 'lobby' ? null : buildFixtureState(scenario);
  let snap: RoomSnapshot = buildFixtureSnapshot(me, scenario, state ? toPublicState(state) : null);
  let botTimer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let lastVersion = -1;

  const publish = (events: GameEvent[] = []) => {
    if (stopped) return;
    const now = Date.now();
    const game = state ? toPublicState(state) : null;
    const toAct = game && game.phase !== 'game-over' ? getPlayersToAct(game) : [];
    const timer = snap.rules.turnTimerSeconds;
    const limit = snap.rules.gameTimeLimitMinutes;
    snap = {
      ...snap,
      game,
      status: !game ? 'lobby' : game.phase === 'game-over' ? 'finished' : 'playing',
      recentEvents: events,
      serverNow: now,
      updatedAt: now,
      decisionDeadline:
        timer > 0 && toAct.length && !snap.paused
          ? game && game.version === lastVersion && snap.decisionDeadline
            ? snap.decisionDeadline
            : now + timer * 1000
          : null,
      timeLimitRemainingMs: limit > 0 && state ? Math.max(0, limit * 60_000 - (now - state.startedAt)) : null,
    };
    lastVersion = game?.version ?? -1;
    useCoreStore.getState().applySnapshot(snap);
    scheduleBots();
  };

  const mine = (playerId: PlayerId) => snap.seats.some((s) => s.playerId === playerId && controlsSeat(s, me));

  const scheduleBots = () => {
    clearTimeout(botTimer);
    if (!state || snap.paused || state.phase === 'game-over') return;
    const game = toPublicState(state);
    const candidates = new Set<PlayerId>(getPlayersToAct(game));
    for (const t of game.trades) if (t.status === 'open') candidates.add(t.to);
    const botPlayer = [...candidates].find((p) => !mine(p));
    if (!botPlayer) return;
    botTimer = setTimeout(() => {
      if (!state || stopped) return;
      const action = chooseBotAction(toPublicState(state), botPlayer);
      if (!action) return;
      const res = applyAction(state, botPlayer, action);
      if (res.ok) {
        state = res.state;
        publish(res.events);
      }
    }, BOT_DELAY_MS);
  };

  const updateSeat = (playerId: PlayerId, patch: Partial<Seat>) => {
    snap = { ...snap, seats: snap.seats.map((s) => (s.playerId === playerId ? { ...s, ...patch } : s)) };
  };

  const handle = async <E extends RequestName>(event: E, payload: RequestPayload<E>): Promise<Ack<unknown>> => {
    const p = payload as Record<string, unknown>;
    switch (event as RequestName) {
      case 'room:join':
        return ok(snap);
      case 'room:leave':
      case 'room:delete':
        return ok(undefined);
      case 'room:updateRules': {
        const rules = normalizeRules({ ...snap.rules, ...(p.rules as object) });
        snap = { ...snap, rules };
        if (state) state = { ...state, rules };
        publish();
        return ok(undefined);
      }
      case 'room:pause':
        snap = { ...snap, paused: { by: me, reason: 'manual', disconnectedPlayers: [], since: Date.now() } };
        publish();
        return ok(undefined);
      case 'room:resume':
        snap = { ...snap, paused: null };
        publish();
        return ok(undefined);
      case 'room:start': {
        if (snap.seats.length < 2) return fail('Add at least 2 players to start.');
        state = createGame({
          id: `dev-${Date.now()}`,
          players: snap.seats.map(({ playerId, name, token, color }) => ({ id: playerId, name, token, color })),
          rules: snap.rules,
          seed: Date.now() >>> 0,
          now: Date.now(),
        });
        publish(state.log);
        return ok(undefined);
      }
      case 'seat:add': {
        const id = `p${Date.now().toString(36)}`;
        const seat: Seat = {
          playerId: id,
          name: String(p.name),
          token: p.token as Seat['token'],
          color: String(p.color),
          controller: p.bot ? { kind: 'bot' } : { kind: 'human', clientId: me },
          connected: true,
          originalClientId: p.bot ? null : me,
        };
        snap = { ...snap, seats: [...snap.seats, seat] };
        publish();
        return ok({ playerId: id });
      }
      case 'seat:update': {
        const { playerId, name, token, color } = p as { playerId: string; name?: string; token?: Seat['token']; color?: string };
        updateSeat(playerId, { ...(name ? { name } : {}), ...(token ? { token } : {}), ...(color ? { color } : {}) });
        publish();
        return ok(undefined);
      }
      case 'seat:remove':
        snap = { ...snap, seats: snap.seats.filter((s) => s.playerId !== p.playerId) };
        publish();
        return ok(undefined);
      case 'seat:assign': {
        const to = p.to as { kind: 'me' | 'bot' | 'vacant' | 'client'; clientId?: string };
        const controller: Seat['controller'] =
          to.kind === 'me'
            ? { kind: 'human', clientId: me }
            : to.kind === 'client'
              ? { kind: 'human', clientId: to.clientId! }
              : { kind: to.kind };
        updateSeat(String(p.playerId), { controller, connected: true });
        if (snap.paused?.disconnectedPlayers.includes(String(p.playerId))) {
          const rest = snap.paused.disconnectedPlayers.filter((id) => id !== p.playerId);
          snap = { ...snap, paused: { ...snap.paused, disconnectedPlayers: rest } };
        }
        publish();
        return ok(undefined);
      }
      case 'game:action': {
        if (!state) return fail('The game has not started.');
        if (snap.paused) return fail('The game is paused.');
        const playerId = String(p.playerId);
        if (!mine(playerId)) return fail("You don't control that player.");
        if (typeof p.expectedVersion === 'number' && p.expectedVersion !== state.version) {
          return fail('The game moved on — try again.');
        }
        const res = applyAction(state, playerId, p.action as Parameters<typeof applyAction>[2]);
        if (!res.ok) return fail(res.error);
        state = res.state;
        publish(res.events);
        return ok(undefined);
      }
      default:
        return fail(`${event} is not supported by the dev mock.`);
    }
  };

  const unregister = registerLocalRoom(DEV_ROOM_CODE, handle as unknown as LocalRoomHandler);
  useCoreStore.getState().forgetRoom(DEV_ROOM_CODE);
  publish();

  return {
    code: DEV_ROOM_CODE,
    stop: () => {
      stopped = true;
      clearTimeout(botTimer);
      unregister();
      useCoreStore.getState().forgetRoom(DEV_ROOM_CODE);
    },
  };
}
