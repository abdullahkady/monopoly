# @monopoly/engine API contract

These signatures are fixed. Server and web are built against them in parallel.
Changing a signature requires the orchestrator's approval.

```ts
// board.ts
export const BOARD: readonly Space[];                       // 40 spaces, index === position
export const COLOR_GROUPS: Record<ColorGroup, SpaceIndex[]>;
export function isOwnable(space: Space): space is OwnableSpace;
export function getSpace(index: SpaceIndex): Space;

// cards.ts
export const CARDS: Record<DeckId, readonly Card[]>;        // 16 Chance + 16 Community Chest (current US edition)
export function getCard(id: string): Card;

// createGame.ts
export interface CreateGameOptions {
  id: string;
  players: PlayerSetup[];   // 2..8, in turn order (caller decides order)
  rules: HouseRules;        // already normalized
  seed: number;             // 32-bit integer for the PRNG
  now: number;              // ms epoch, stored as startedAt
}
export function createGame(opts: CreateGameOptions): GameState;   // shuffles decks, emits GAME_STARTED + TURN_STARTED

// applyAction.ts
// Validates and applies one action. Never throws on illegal input: it returns { ok: false, error }.
// Never mutates the input state (return a new object; structuredClone is fine).
// `events` contains only the events produced by this action; they are also appended to state.log.
export function applyAction(state: GameState, actor: Actor, action: GameAction | SystemAction): ApplyResult;

// legal.ts  (selectors take GameStateView = GameState | PublicGameState and must only read public fields)
export function getLegalActions(state: GameStateView, player: PlayerId): LegalActions;
// Players the game is blocked on right now (current roller, current bidder, active debtor, players with
// pending mortgage decisions). Trade recipients are NOT included because trades never block the game.
export function getPlayersToAct(state: GameStateView): PlayerId[];

// publicState.ts
export function toPublicState(state: GameState): PublicGameState;   // strips rngState and deck order

// selectors.ts
export function calculateRent(state: GameStateView, space: SpaceIndex, diceTotal: number): number;
export function netWorth(state: GameStateView, player: PlayerId): number; // cash + property price (mortgage value if mortgaged) + building cost
export function ownsFullGroup(state: GameStateView, player: PlayerId, group: ColorGroup): boolean;

// bot/index.ts
// Returns the next action the bot wants to take for `player`, or null if it has nothing to do.
// Must always return a LEGAL action when getPlayersToAct(state) includes `player`.
// Must be deterministic and must not read hidden info (accepts GameStateView).
export function chooseBotAction(state: GameStateView, player: PlayerId): GameAction | null;
```
