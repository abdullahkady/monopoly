import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..', '..');
const SERVER_ENTRY = join(ROOT, 'packages', 'server', 'dist', 'index.js');

export interface ServerHandle {
  port: number;
  url: string;
  dataDir: string;
  /** stdout + stderr of every process started for this handle (for debugging). */
  output: string[];
  start(): Promise<void>;
  /** SIGKILL: simulates a crash (no graceful shutdown). */
  kill(): Promise<void>;
  /** SIGTERM: graceful shutdown. */
  stop(): Promise<void>;
}

async function waitForHealth(url: string, timeoutMs: number, proc: ChildProcess): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) throw new Error(`server exited early with code ${proc.exitCode}`);
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`server at ${url} did not become healthy within ${timeoutMs}ms`);
}

/**
 * Own production server instance (built bundle) with its own DATA_DIR, for tests that need to
 * kill / restart the server. Assumes `npm run build` already ran (the main webServer does it).
 */
export function createServer(opts: { port: number; name: string }): ServerHandle {
  const dataDir = join(ROOT, 'e2e', '.data', opts.name);
  rmSync(dataDir, { recursive: true, force: true });
  mkdirSync(dataDir, { recursive: true });
  let proc: ChildProcess | null = null;
  const output: string[] = [];
  const url = `http://localhost:${opts.port}`;

  const exited = (p: ChildProcess) =>
    new Promise<void>((r) => {
      if (p.exitCode !== null || p.signalCode !== null) r();
      else p.once('exit', () => r());
    });

  return {
    port: opts.port,
    url,
    dataDir,
    output,
    async start() {
      if (proc && proc.exitCode === null && proc.signalCode === null) throw new Error('already running');
      proc = spawn(process.execPath, [SERVER_ENTRY], {
        cwd: ROOT,
        env: { ...process.env, NODE_ENV: 'production', PORT: String(opts.port), DATA_DIR: dataDir, LOG_LEVEL: 'warn' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      proc.stdout?.on('data', (d) => output.push(String(d)));
      proc.stderr?.on('data', (d) => output.push(String(d)));
      await waitForHealth(url, 20_000, proc);
    },
    async kill() {
      if (!proc) return;
      const p = proc;
      p.kill('SIGKILL');
      await exited(p);
      proc = null;
    },
    async stop() {
      if (!proc) return;
      const p = proc;
      p.kill('SIGTERM');
      await exited(p);
      proc = null;
    },
  };
}
