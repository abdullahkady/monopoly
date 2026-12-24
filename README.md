# Monopoly

## Deploy

The whole game is one Node.js server: it serves the web app, a small REST API and Socket.IO on a single
port, and stores rooms in a SQLite file. Games in progress survive restarts (they come back paused and
resume when the players reconnect).

**Docker** (recommended):

```sh
docker build -t monopoly .
docker run -d --name monopoly -p 3000:3000 -v monopoly-data:/app/data monopoly
```

Open `http://<host>:3000` from any device on the network. Put it behind an HTTPS reverse proxy for the
internet; the proxy must forward WebSocket upgrades for `/socket.io`.

**Without Docker** (Node 22.13+):

```sh
npm ci
npm run build
NODE_ENV=production npm start
```

**Development**: `npm run dev` runs the server on :3000 and Vite on :5173 (which proxies `/api` and
`/socket.io` to the server). Open `http://localhost:5173`.

| Variable      | Default                      | Purpose                                                        |
| ------------- | ---------------------------- | -------------------------------------------------------------- |
| `PORT`        | `3000`                       | HTTP + Socket.IO port                                          |
| `HOST`        | `0.0.0.0`                    | Bind address                                                   |
| `DATA_DIR`    | `./data` (`/app/data` in Docker) | Directory for `monopoly.sqlite`                            |
| `WEB_DIST`    | auto                         | Built web app; defaults to `../public` next to the server bundle, then `packages/web/dist` |
| `CORS_ORIGIN` | (none)                       | Comma-separated extra origins allowed to call the API cross-origin (`*` = any). Localhost is allowed outside production. |
| `LOG_LEVEL`   | `info`                       | `debug`, `info`, `warn`, `error` or `silent`                   |
