# Architecture

One Node.js process serves the web app (static files), a small REST API, and Socket.IO.
The server is authoritative; the rules engine runs only there for real games.

```
packages/
  engine/    @monopoly/engine    Pure, deterministic rules engine + bot. No I/O. Shared by server and web.
  protocol/  @monopoly/protocol  Socket.IO event and snapshot types. Types and constants only.
  server/    @monopoly/server    Express + Socket.IO + SQLite (node:sqlite). Rooms, seats, pause, bots, timers.
  web/       @monopoly/web       React + Vite. src/core = logic/hooks; src/themes/{modern,retro} = presentation.
```

## Ownership rules (for contributors and agents)

- `packages/engine/src/types.ts`, `rules.ts`, `index.ts`, `API.md`, `packages/protocol/src/index.ts`,
  and `packages/web/src/core/theme.ts` are **contracts**. Don't change them without the orchestrator's sign-off.
  Additive, backwards-compatible changes are OK if you report them.
- Each package is owned by one agent at a time. Don't edit files in another package; report the needed change instead.
- Don't add dependencies without reporting them. Use `npm install <pkg> -w @monopoly/<pkg>` from the repo root.

## Key flows

- **Identity**: the server issues `{clientId, clientSecret}` (event `session`). The browser keeps it in localStorage
  and sends it in the Socket.IO handshake `auth`. Room URL: `/room/:code`.
- **Actions**: client emits `game:action {code, playerId, action, expectedVersion}`. The server checks the client
  controls the seat and the room isn't paused, calls `applyAction`, persists, then broadcasts `room:snapshot`
  (with `toPublicState`) and `recentEvents`.
- **Bots**: after every state change the server computes `getPlayersToAct`; for bot-controlled seats it schedules
  `chooseBotAction` after `rules.botDelayMs`. Bots also answer trades addressed to them. Nothing runs while paused.
- **Pause**: manual (any seat holder) or automatic on disconnect (`rules.autoPauseOnDisconnect`). Resume is always
  allowed; disconnected seats can be substituted via `seat:assign` (to bot, to me, or to another client).
- **Persistence**: SQLite file at `$DATA_DIR/monopoly.sqlite` (default `./data`). Rooms are saved after every change
  and reloaded on boot (paused if a game was in progress).
- **Deploy**: `docker build -t monopoly . && docker run -p 3000:3000 -v monopoly-data:/app/data monopoly`.
