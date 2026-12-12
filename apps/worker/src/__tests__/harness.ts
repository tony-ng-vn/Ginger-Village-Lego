import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unstable_startWorker } from 'wrangler';
import type { WsClientMessage, WsServerMessage } from '@gingerbread/domain';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WRANGLER_CONFIG = path.resolve(__dirname, '../../wrangler.toml');

type WranglerWorkerInstance = Awaited<ReturnType<typeof unstable_startWorker>>;

export interface StartedTestWorker {
  readonly worker: WranglerWorkerInstance;
  readonly baseUrl: string;
  readonly wsBaseUrl: string;
  readonly stop: () => Promise<void>;
}

export async function startTestWorker(hosted = false): Promise<StartedTestWorker> {
  const worker = await unstable_startWorker({
    config: hosted ? path.resolve(__dirname, '../../wrangler.site.toml') : WRANGLER_CONFIG,
    dev: {
      server: {
        hostname: '127.0.0.1',
        port: 0,
      },
      persist: false,
      inspector: false,
    },
  });

  await worker.ready;
  const url = await worker.url;
  const baseUrl = url.toString().replace(/\/$/, '');
  const wsBaseUrl = baseUrl.replace(/^http/, 'ws');

  return {
    worker,
    baseUrl,
    wsBaseUrl,
    stop: async () => {
      await worker.dispose();
    },
  };
}

export async function httpJson<T>(
  baseUrl: string,
  pathAndQuery: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
): Promise<{ status: number; headers: Headers; data: T; rawText: string }> {
  const headers: Record<string, string> = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  };

  const res = await fetch(`${baseUrl}${pathAndQuery}`, {
    method: options.method ?? (options.body !== undefined ? 'POST' : 'GET'),
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const rawText = await res.text();
  let data = null as T;
  try {
    data = JSON.parse(rawText) as T;
  } catch {
    // Non-JSON response
  }
  return { status: res.status, headers: res.headers, data, rawText };
}

interface NodeWebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: string, listener: (ev: unknown) => void): void;
}

type NodeWebSocketCtor = new (url: string) => NodeWebSocketLike;

export class TestWsClient {
  private readonly ws: NodeWebSocketLike;
  private readonly received: WsServerMessage[] = [];
  private readonly waiters: Array<{
    predicate: (msg: WsServerMessage) => boolean;
    resolve: (msg: WsServerMessage) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }> = [];

  private constructor(ws: NodeWebSocketLike) {
    this.ws = ws;
    ws.addEventListener('message', (event: unknown) => {
      const raw = (event as { data?: unknown }).data;
      if (typeof raw !== 'string') return;
      let parsed: WsServerMessage;
      try {
        parsed = JSON.parse(raw) as WsServerMessage;
      } catch {
        return;
      }

      const matchIdx = this.waiters.findIndex((w) => w.predicate(parsed));
      if (matchIdx >= 0) {
        const waiter = this.waiters.splice(matchIdx, 1)[0]!;
        clearTimeout(waiter.timer);
        waiter.resolve(parsed);
      } else {
        this.received.push(parsed);
      }
    });
  }

  static connect(url: string, timeoutMs = 5_000): Promise<TestWsClient> {
    return new Promise((resolve, reject) => {
      const WsCtor = (globalThis as unknown as { WebSocket: NodeWebSocketCtor }).WebSocket;
      const ws = new WsCtor(url);
      const client = new TestWsClient(ws);

      const timer = setTimeout(() => {
        reject(new Error(`Timed out connecting WebSocket to ${url}`));
      }, timeoutMs);

      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve(client);
      });
      ws.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error(`WebSocket connection error for ${url}`));
      });
    });
  }

  send(message: WsClientMessage): void {
    this.ws.send(JSON.stringify(message));
  }

  waitForMessage<T extends WsServerMessage = WsServerMessage>(
    predicate: (msg: WsServerMessage) => boolean,
    timeoutMs = 5_000,
  ): Promise<T> {
    const existingIdx = this.received.findIndex(predicate);
    if (existingIdx >= 0) {
      const found = this.received.splice(existingIdx, 1)[0]!;
      return Promise.resolve(found as T);
    }

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex((w) => w.timer === timer);
        if (idx >= 0) this.waiters.splice(idx, 1);
        reject(new Error(`Timed out waiting for WebSocket message after ${timeoutMs}ms`));
      }, timeoutMs);

      this.waiters.push({
        predicate,
        resolve: resolve as (msg: WsServerMessage) => void,
        reject,
        timer,
      });
    });
  }

  close(): void {
    try {
      this.ws.close(1000, 'test-complete');
    } catch {
      // Ignore close errors
    }
  }
}
