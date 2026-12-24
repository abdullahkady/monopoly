import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { io } from 'socket.io-client';
import { chooseBotAction, getPlayersToAct } from '@monopoly/engine';
import type { HouseRules, PlayerId } from '@monopoly/engine';
import type { RoomSnapshot } from '@monopoly/protocol';
import {
  bootServer,
  cleanupTempDirs,
  currentPlayerId,
  sleep,
  tempDataDir,
  TestClient,
  type TestServer,
} from './helpers.js';

let t: TestServer;
const clients: TestClient[] = [];

async function connect(auth?: { clientId: string; clientSecret: string }): Promise<TestClient> {
  const c = await TestClient.connect(t.url, auth);
  clients.push(c);
  return c;
}

async function twoPlayerGame(rules: Partial<HouseRules> = {}) {
  const a = await connect();
  const b = await connect();
  const code = await a.createRoom(rules);
  await b.call('room:join', { code, displayName: 'Bob' });
  const { playerId: pa } = await a.addSeat(code, 'Alice', 'car', '#e53935');
  const { playerId: pb } = await b.addSeat(code, 'Bob', 'dog', '#1e88e5');
  await a.call('room:start', { code });
  await a.waitFor(code, (s) => s.status === 'playing', 5000, 'game start');
  await b.waitFor(code, (s) => s.status === 'playing', 5000, 'game start (b)');
  return { a, b, code, pa, pb };
}

/** Plays legal bot moves through `client` until `target` is the current player in pre-roll. */
async function playUntilTurnOf(client: TestClient, code: string, target: PlayerId) {
  for (let i = 0; i < 200; i++) {
    const s = client.snap(code);
    const game = s.game!;
    if (currentPlayerId(s) === target && game.phase === 'pre-roll') return;
    const actor = getPlayersToAct(game)[0];
    if (!actor) throw new Error('nobody to act');
    const action = chooseBotAction(game, actor);
    if (!action) throw new Error('bot returned no action');
    const v = game.version;
    const res = await client.act(code, actor, action, v);
    expect(res).toEqual({ ok: true });
    await client.waitFor(code, (x) => x.game!.version > v);
  }
  throw new Error('turn never came');
}

const paused = (s: RoomSnapshot) => s.paused !== null;

beforeAll(async () => {
  t = await bootServer();
});

afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});

afterAll(async () => {
  await t?.stop();
  cleanupTempDirs();
});

describe('rooms', () => {
  it('issues a session and reuses it on reconnect', async () => {
    const c1 = await connect();
    expect(c1.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(c1.session.clientSecret.length).toBeGreaterThanOrEqual(40);
    c1.close();
    const c2 = await connect(c1.session);
    expect(c2.session).toEqual(c1.session);
    const c3 = await connect({ clientId: c1.id, clientSecret: 'x'.repeat(43) });
    expect(c3.id).not.toBe(c1.id);
  });

  it('serves health and public rooms over HTTP', async () => {
    const a = await connect();
    const pub = await a.createRoom({}, 'Public', true);
    const priv = await a.createRoom({}, 'Private', false);
    expect(await (await fetch(`${t.url}/api/health`)).json()).toEqual({ ok: true });
    const list = (await (await fetch(`${t.url}/api/rooms`)).json()) as { code: string }[];
    expect(list.some((r) => r.code === pub)).toBe(true);
    expect(list.some((r) => r.code === priv)).toBe(false);
    const mine = await a.call<{ code: string }[]>('room:list', {});
    expect(mine.map((r) => r.code)).toEqual(expect.arrayContaining([pub, priv]));
  });

  it('creates, joins, adds seats and starts a game', async () => {
    const a = await connect();
    const b = await connect();
    const code = await a.createRoom({ startingCash: 99999, bogus: 1 } as Partial<HouseRules>);
    expect(code).toMatch(/^[A-HJKMNP-Z]{5}$/);
    expect(a.snap(code).rules.startingCash).toBe(10000);
    expect('bogus' in a.snap(code).rules).toBe(false);

    const joined = await b.call<RoomSnapshot>('room:join', { code: code.toLowerCase(), displayName: '  Bob\u0000\u202E  ' });
    expect(joined.members.find((m) => m.clientId === b.id)?.displayName).toBe('Bob');
    await b.call('room:join', { code, displayName: 'Bob' }); // idempotent
    expect(b.snap(code).members).toHaveLength(2);

    const { playerId: pa } = await a.addSeat(code, 'A'.repeat(60), 'car', '#E53935');
    expect((await b.raw('seat:add', { code, name: 'Bob', token: 'car', color: '#1e88e5', bot: false })).ok).toBe(false);
    expect((await b.raw('seat:add', { code, name: 'Bob', token: 'dog', color: 'red', bot: false })).ok).toBe(false);
    expect((await b.raw('room:start', { code })).ok).toBe(false); // not host
    expect((await a.raw('room:start', { code })).ok).toBe(false); // one seat
    const { playerId: pb } = await b.addSeat(code, 'Bob', 'dog', '#1e88e5');
    expect(a.snap(code).seats.find((s) => s.playerId === pa)?.name).toHaveLength(24);

    await a.call('room:start', { code });
    const s = await b.waitFor(code, (x) => x.status === 'playing');
    expect(s.game?.players.map((p) => p.id)).toEqual([pa, pb]);
    expect(s.game && 'rngState' in s.game).toBe(false);
    expect(s.seats.every((seat) => seat.connected)).toBe(true);
    expect((await a.raw('seat:add', { code, name: 'Late', token: 'hat', color: '#43a047', bot: true })).ok).toBe(false);
  });

  it('only lets a client act for seats it controls, and survives bad input', async () => {
    const { a, b, code, pa } = await twoPlayerGame();
    const v = a.snap(code).game!.version;
    expect((await b.act(code, pa, { type: 'ROLL_DICE' })).ok).toBe(false);
    expect((await a.act(code, pa, { type: 'ROLL_DICE' }, v + 5)).ok).toBe(false);
    expect((await a.raw('game:action', { code, playerId: pa, action: { type: 'END_GAME_TIME_LIMIT' } })).ok).toBe(false);
    for (const bad of [null, 'x', 42, [], { code: 'zz' }, { code: 'ILOVE' }, { code, playerId: {}, action: 1, to: 'me' }]) {
      expect((await a.raw('game:action', bad)).ok).toBe(false);
      expect((await a.raw('seat:assign', bad)).ok).toBe(false);
      expect((await a.raw('seat:remove', bad)).ok).toBe(false);
    }
    expect((await a.raw('room:join', { code: 'ZZZZZ', displayName: 'x' })).ok).toBe(false);
    expect(await a.act(code, pa, { type: 'ROLL_DICE' }, v)).toEqual({ ok: true });
    await b.waitFor(code, (s) => s.game!.version > v && s.recentEvents.length > 0);
  });

  it('blocks actions while paused; only seat holders or the host may pause', async () => {
    const { a, b, code, pa } = await twoPlayerGame();
    const spectator = await connect();
    await spectator.call('room:join', { code, displayName: 'Watcher' });
    expect((await spectator.raw('room:pause', { code })).ok).toBe(false);

    await b.call('room:pause', { code });
    const s = await a.waitFor(code, paused);
    expect(s.paused).toMatchObject({ by: b.id, reason: 'manual' });
    const res = await a.act(code, pa, { type: 'ROLL_DICE' });
    expect(res.ok).toBe(false);

    await a.call('room:resume', { code });
    await a.waitFor(code, (x) => !paused(x));
    expect(await a.act(code, pa, { type: 'ROLL_DICE' })).toEqual({ ok: true });
  });

  it('auto-pauses when a player disconnects and auto-resumes when they return', async () => {
    const { a, b, code, pb } = await twoPlayerGame();
    b.close();
    const s = await a.waitFor(code, paused, 5000, 'auto pause');
    expect(s.paused).toMatchObject({ reason: 'disconnect', by: null, disconnectedPlayers: [pb] });
    expect(s.seats.find((x) => x.playerId === pb)?.connected).toBe(false);
    expect(a.notices.some((n) => n.level === 'warn')).toBe(true);

    const b2 = await connect(b.session);
    await b2.waitFor(code, (x) => x.paused === null, 5000, 'snapshot on reconnect');
    await a.waitFor(code, (x) => x.paused === null, 5000, 'auto resume');
  });

  it('substitutes a disconnected player with another member or a bot, and lets the owner reclaim', async () => {
    const { a, b, code, pa, pb } = await twoPlayerGame({ botDelayMs: 0 });
    const c = await connect();
    await c.call('room:join', { code, displayName: 'Carol' });
    expect((await c.raw('seat:assign', { code, playerId: pa, to: { kind: 'me' } })).ok).toBe(false); // Alice is online

    b.close();
    await a.waitFor(code, paused);
    await c.call('seat:assign', { code, playerId: pb, to: { kind: 'me' } });
    let s = await a.waitFor(code, (x) => !paused(x), 5000, 'resume after takeover');
    expect(s.seats.find((x) => x.playerId === pb)?.controller).toEqual({ kind: 'human', clientId: c.id });

    // Carol hands Bob's seat to the bot; Alice hands hers to the bot too, so bots play on.
    await c.call('seat:assign', { code, playerId: pb, to: { kind: 'bot' } });
    await a.call('seat:assign', { code, playerId: pa, to: { kind: 'bot' } });
    const v = a.snap(code).game!.version;
    await a.waitFor(code, (x) => x.game!.version >= v + 5 || x.status === 'finished', 10000, 'bots playing');

    // Original owners reclaim their seats.
    const b2 = await connect(b.session);
    await b2.call('seat:assign', { code, playerId: pb, to: { kind: 'me' } });
    await a.call('seat:assign', { code, playerId: pa, to: { kind: 'me' } });
    s = await a.waitFor(code, (x) => x.seats.every((seat) => seat.controller.kind === 'human'));
    expect(s.seats.find((x) => x.playerId === pb)?.controller).toEqual({ kind: 'human', clientId: b2.id });
    await sleep(100);
    const settled = a.snap(code).game!.version;
    await sleep(300);
    expect(a.snap(code).game!.version).toBe(settled);
  });

  it('supports hot-seat play: one client controlling two seats', async () => {
    const a = await connect();
    const code = await a.createRoom();
    const { playerId: p1 } = await a.addSeat(code, 'One', 'car', '#e53935');
    const { playerId: p2 } = await a.addSeat(code, 'Two', 'dog', '#1e88e5');
    await a.call('room:start', { code });
    await a.waitFor(code, (s) => s.status === 'playing');
    expect(currentPlayerId(a.snap(code))).toBe(p1);
    await playUntilTurnOf(a, code, p2);
    expect(await a.act(code, p2, { type: 'ROLL_DICE' })).toEqual({ ok: true });
  });

  it('lets only the host or the adder edit or remove a bot seat', async () => {
    const host = await connect();
    const guest = await connect();
    const other = await connect();
    const code = await host.createRoom();
    await guest.call('room:join', { code, displayName: 'Guest' });
    await other.call('room:join', { code, displayName: 'Other' });
    const { playerId: hostBot } = await host.addSeat(code, 'Host bot', 'car', '#e53935', true);
    const { playerId: guestBot } = await guest.addSeat(code, 'Guest bot', 'dog', '#1e88e5', true);
    const { playerId: guestBot2 } = await guest.addSeat(code, 'Guest bot 2', 'hat', '#43a047', true);
    const s = await host.waitFor(code, (x) => x.seats.length === 3);
    expect(s.seats.find((x) => x.playerId === hostBot)?.originalClientId).toBe(host.id);
    expect(s.seats.find((x) => x.playerId === guestBot)?.originalClientId).toBe(guest.id);

    // Guest cannot touch the host's bot.
    expect((await guest.raw('seat:remove', { code, playerId: hostBot })).ok).toBe(false);
    expect((await guest.raw('seat:update', { code, playerId: hostBot, name: 'Mine now' })).ok).toBe(false);
    // A third member cannot touch the guest's bot.
    expect((await other.raw('seat:remove', { code, playerId: guestBot })).ok).toBe(false);
    expect((await other.raw('seat:update', { code, playerId: guestBot, name: 'Nope' })).ok).toBe(false);

    // The adder can edit and remove their own bot.
    await guest.call('seat:update', { code, playerId: guestBot, name: 'Renamed' });
    await guest.waitFor(code, (x) => x.seats.some((seat) => seat.name === 'Renamed'));
    await guest.call('seat:remove', { code, playerId: guestBot });
    // The host can edit and remove anyone's bot, and their own.
    await host.call('seat:update', { code, playerId: guestBot2, name: 'Host renamed' });
    await host.call('seat:remove', { code, playerId: guestBot2 });
    await host.call('seat:remove', { code, playerId: hostBot });
    await host.waitFor(code, (x) => x.seats.length === 0);
  });

  it('enforces rule update permissions', async () => {
    const a = await connect();
    const b = await connect();
    const code = await a.createRoom();
    await b.call('room:join', { code, displayName: 'Bob' });
    expect((await b.raw('room:updateRules', { code, rules: { jailFine: 100 } })).ok).toBe(false);
    await a.call('room:updateRules', { code, rules: { jailFine: 100, freeParking: 'nope', auctionsEnabled: 'yes' } });
    let s = await b.waitFor(code, (x) => x.rules.jailFine === 100);
    expect(s.rules.freeParking).toBe('nothing');
    expect(s.rules.auctionsEnabled).toBe(true);

    await a.addSeat(code, 'A', 'car', '#e53935');
    await a.addSeat(code, 'Bot', 'dog', '#1e88e5', true);
    await a.call('room:start', { code });
    await a.waitFor(code, (x) => x.status === 'playing');
    await a.call('room:pause', { code }); // stop the bot before it can play
    expect((await b.raw('room:updateRules', { code, rules: { jailFine: 20 } })).ok).toBe(false);
    await a.call('room:updateRules', { code, rules: { jailFine: 20 } });
    s = await b.waitFor(code, (x) => x.rules.jailFine === 20);
    expect(s.game?.rules.jailFine).toBe(20);
    await a.call('room:resume', { code });
    expect((await a.raw('room:updateRules', { code, rules: { jailFine: 30 } })).ok).toBe(false);
  });

  it('transfers host on leave, vacates seats in game, and closes deleted rooms', async () => {
    const { a, b, code, pa } = await twoPlayerGame({ autoPauseOnDisconnect: false });
    await a.call('room:leave', { code });
    const s = await b.waitFor(code, (x) => x.hostClientId === b.id);
    expect(s.seats.find((x) => x.playerId === pa)?.controller).toEqual({ kind: 'vacant' });
    expect(s.members.map((m) => m.clientId)).toEqual([b.id]);

    const c = await connect();
    await c.call('room:join', { code, displayName: 'Carol' });
    await c.call('seat:assign', { code, playerId: pa, to: { kind: 'me' } });
    expect((await c.raw('room:delete', { code })).ok).toBe(false);
    await b.call('room:delete', { code });
    await sleep(100);
    expect(c.closed).toEqual([{ code, reason: expect.any(String) }]);
    expect((await c.raw('room:join', { code, displayName: 'Carol' })).ok).toBe(false);
  });

  it('lets the bot decide when the decision timer expires', async () => {
    const { a, code } = await twoPlayerGame({ turnTimerSeconds: 0.3 });
    const s = a.snap(code);
    expect(s.decisionDeadline).toBeGreaterThan(s.serverNow);
    const v = s.game!.version;
    await a.waitFor(code, (x) => x.game!.version > v, 5000, 'timeout action');
    expect(a.notices.some((n) => n.message.includes("Time's up"))).toBe(true);
  });

  it('ends the game when the time limit runs out', async () => {
    const { a, code } = await twoPlayerGame({ gameTimeLimitMinutes: 0.01 });
    expect(a.snap(code).timeLimitRemainingMs).toBeGreaterThan(0);
    const s = await a.waitFor(code, (x) => x.status === 'finished', 5000, 'time limit');
    expect(s.game?.endReason).toBe('time-limit');
    expect(s.timeLimitRemainingMs).toBeNull();
  });

  it('serves the web app with SPA fallback alongside Socket.IO polling', async () => {
    const web = tempDataDir();
    writeFileSync(join(web, 'index.html'), '<!doctype html><title>spa</title>');
    const withWeb = await bootServer(undefined, { webDist: web });
    try {
      const page = await fetch(`${withWeb.url}/room/ABCDE`);
      expect(page.status).toBe(200);
      expect(await page.text()).toContain('spa');
      expect((await fetch(`${withWeb.url}/api/nope`)).status).toBe(404);
      const polling = io(withWeb.url, { transports: ['polling'], reconnection: false, forceNew: true });
      const session = await new Promise<{ clientId: string }>((resolve) => polling.once('session', resolve));
      expect(session.clientId).toMatch(/^[0-9a-f-]{36}$/);
      polling.close();
    } finally {
      await withWeb.stop();
    }
  });

  it('rate-limits event floods per socket', async () => {
    const limited = await bootServer(undefined, { rateLimit: { perSecond: 5, burst: 10 } });
    const c = await TestClient.connect(limited.url);
    try {
      const results = await Promise.all(Array.from({ length: 30 }, () => c.raw('room:list', {})));
      expect(results.filter((r) => r.ok).length).toBeLessThanOrEqual(11);
      expect(results.some((r) => !r.ok && r.error.includes('Too many'))).toBe(true);
    } finally {
      c.close();
      await limited.stop();
    }
  });
});
