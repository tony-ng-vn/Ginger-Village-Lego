import { fileURLToPath } from 'node:url';
import { unstable_startWorker } from 'wrangler';

// Each test run gets empty storage. A failed run cannot change the next village.
const hosted = process.env.GINGER_HOSTED === '1';
const path = name => fileURLToPath(new URL('../' + name, import.meta.url));
const worker = await unstable_startWorker({
  entrypoint: path('src/__tests__/playwrightWorker.ts'),
  config: path(hosted ? 'wrangler.site.toml' : 'wrangler.toml'),
  dev: { server: { hostname: '127.0.0.1', port: Number(process.env.GINGER_TEST_API_PORT ?? 8787) }, persist: false, inspector: false },
});
await worker.ready;
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => worker.dispose());
