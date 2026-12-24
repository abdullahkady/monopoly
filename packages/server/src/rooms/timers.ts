import { chooseBotAction, getPlayersToAct } from '@monopoly/engine';
import type { Actor, GameAction, GameEvent, GameState, HouseRules, PlayerId, SystemAction } from '@monopoly/engine';
import type { SeatController } from '@monopoly/protocol';
import type { Logger } from '../log.js';
import { BotBudget, decisionKey, fallbackActions, nextBotStep, type BotStep } from './bots.js';

/** The parts of a Room the timers drive. */
export interface TimerHost {
  readonly code: string;
  readonly game: GameState | null;
  readonly rules: HouseRules;
  /** Playing, not paused, not over. */
  canRun(): boolean;
  controllerOf(player: PlayerId): SeatController | undefined;
  playerName(player: PlayerId): string;
  remainingPlayMs(now: number): number | null;
  /** Applies an action without committing; returns its events, or null if the engine rejected it. */
  applyAutomated(actor: Actor, action: GameAction | SystemAction): { ok: true; events: GameEvent[] } | { ok: false; error: string };
  commit(events: GameEvent[]): void;
  notice(level: 'info' | 'warn', message: string): void;
}

interface Cancelable {
  cancel(): void;
}

function schedule(delayMs: number, fn: () => void): Cancelable {
  if (delayMs <= 0) {
    const h = setImmediate(fn);
    return { cancel: () => clearImmediate(h) };
  }
  const h = setTimeout(fn, delayMs);
  return { cancel: () => clearTimeout(h) };
}

/** Max actions the bot takes for a human whose decision timer expired, per decision. */
const MAX_TIMEOUT_STEPS = 30;

/**
 * Runs bots one action at a time, the per-decision timer, and the game time limit for one room.
 * `refresh()` is called after every state change; nothing runs while the host can't run.
 */
export class RoomTimers {
  private bot: Cancelable | null = null;
  private cachedStep: { version: number; step: BotStep | null } | null = null;
  private budget = new BotBudget();
  private decision: Cancelable | null = null;
  private decisionKeyValue: string | null = null;
  private timeLimit: Cancelable | null = null;
  /** When the current decision timer expires, or null. */
  decisionDeadline: number | null = null;

  constructor(
    private host: TimerHost,
    private log: Logger,
  ) {}

  refresh(now: number): void {
    // Seat controllers can change without a game version bump.
    this.cachedStep = null;
    if (!this.host.canRun()) {
      this.clear();
      return;
    }
    this.refreshBots();
    this.refreshDecision(now);
    this.refreshTimeLimit(now);
  }

  clear(): void {
    this.bot?.cancel();
    this.bot = null;
    this.cachedStep = null;
    this.clearDecision();
    this.timeLimit?.cancel();
    this.timeLimit = null;
  }

  // --- Bots -------------------------------------------------------------------------------------

  private computeStep(game: GameState): BotStep | null {
    if (this.cachedStep?.version !== game.version) {
      this.cachedStep = { version: game.version, step: nextBotStep(game, (p) => this.host.controllerOf(p), this.budget) };
    }
    return this.cachedStep.step;
  }

  private refreshBots(): void {
    const game = this.host.game;
    if (this.bot || !game) return;
    if (!this.computeStep(game)) return;
    this.bot = schedule(this.host.rules.botDelayMs, () => {
      this.bot = null;
      this.runBotStep();
    });
  }

  private runBotStep(): void {
    const game = this.host.game;
    if (!game || !this.host.canRun()) return;
    const step = this.computeStep(game);
    this.cachedStep = null;
    if (!step) return;

    let res = this.host.applyAutomated(step.playerId, step.action);
    if (!res.ok) {
      this.log.error('bot action rejected by engine', {
        room: this.host.code,
        player: step.playerId,
        action: step.action.type,
        error: res.error,
      });
      if (!step.blocking) {
        this.budget.mute(step.playerId);
        this.refreshBots();
        return;
      }
      res = this.applyFallback(step.playerId);
      if (!res.ok) {
        this.budget.stuckAtVersion = game.version;
        this.host.notice('warn', `The bot playing ${this.host.playerName(step.playerId)} is stuck. Take over the seat to continue.`);
        return;
      }
    }
    this.budget.record(step);
    this.host.commit(res.events);
  }

  private applyFallback(player: PlayerId): ReturnType<TimerHost['applyAutomated']> {
    const game = this.host.game;
    let last: ReturnType<TimerHost['applyAutomated']> = { ok: false, error: 'no fallback action' };
    if (!game) return last;
    for (const action of fallbackActions(game, player)) {
      last = this.host.applyAutomated(player, action);
      if (last.ok) return last;
    }
    this.log.error('bot fallback failed', { room: this.host.code, player, error: last.ok ? '' : last.error });
    return last;
  }

  // --- Decision timer ---------------------------------------------------------------------------

  private clearDecision(): void {
    this.decision?.cancel();
    this.decision = null;
    this.decisionKeyValue = null;
    this.decisionDeadline = null;
  }

  private waitingHumans(game: GameState): PlayerId[] {
    return getPlayersToAct(game).filter((p: PlayerId) => this.host.controllerOf(p)?.kind !== 'bot');
  }

  private refreshDecision(now: number): void {
    const game = this.host.game;
    const seconds = this.host.rules.turnTimerSeconds;
    const humans = game && seconds > 0 ? this.waitingHumans(game) : [];
    if (!game || humans.length === 0) {
      this.clearDecision();
      return;
    }
    const key = decisionKey(game, humans);
    if (this.decision && key === this.decisionKeyValue) return;
    this.decision?.cancel();
    this.decisionKeyValue = key;
    this.decisionDeadline = now + seconds * 1000;
    this.decision = schedule(seconds * 1000, () => {
      this.decision = null;
      this.onDecisionExpired();
    });
  }

  private onDecisionExpired(): void {
    this.clearDecision();
    const start = this.host.game;
    if (!start || !this.host.canRun()) return;
    const events: GameEvent[] = [];
    for (const player of this.waitingHumans(start)) {
      for (let i = 0; i < MAX_TIMEOUT_STEPS; i++) {
        const game = this.host.game;
        if (!game || !this.host.canRun() || !getPlayersToAct(game).includes(player)) break;
        const key = decisionKey(game, [player]);
        let res: ReturnType<TimerHost['applyAutomated']> = { ok: false, error: 'no bot action' };
        let action: GameAction | null = null;
        try {
          action = chooseBotAction(game, player);
        } catch (err) {
          this.log.error('chooseBotAction threw', { room: this.host.code, player, err });
        }
        if (action) res = this.host.applyAutomated(player, action);
        if (!res.ok) res = this.applyFallback(player);
        if (!res.ok) break;
        events.push(...res.events);
        const after = this.host.game;
        if (!after || decisionKey(after, [player]) !== key) break;
      }
      this.host.notice('info', `Time's up for ${this.host.playerName(player)} — the bot decided.`);
    }
    this.host.commit(events);
  }

  // --- Game time limit --------------------------------------------------------------------------

  private refreshTimeLimit(now: number): void {
    this.timeLimit?.cancel();
    this.timeLimit = null;
    const remaining = this.host.remainingPlayMs(now);
    if (remaining === null) return;
    this.timeLimit = schedule(Math.max(1, remaining), () => {
      this.timeLimit = null;
      this.onTimeLimit();
    });
  }

  private onTimeLimit(): void {
    if (!this.host.canRun()) return;
    const remaining = this.host.remainingPlayMs(Date.now());
    if (remaining !== null && remaining > 50) {
      this.refreshTimeLimit(Date.now());
      return;
    }
    const res = this.host.applyAutomated('system', { type: 'END_GAME_TIME_LIMIT' });
    if (!res.ok) {
      this.log.error('END_GAME_TIME_LIMIT rejected by engine', { room: this.host.code, error: res.error });
      return;
    }
    this.host.notice('info', "Time's up! The game has ended.");
    this.host.commit(res.events);
  }
}
