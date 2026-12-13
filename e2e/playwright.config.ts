import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const port = Number(process.env.GINGER_TEST_PORT ?? 5173);
if (!Number.isInteger(port) || port < 1024 || port > 65534) throw Error('Invalid GINGER_TEST_PORT');
const apiPort = process.env.GINGER_TEST_PORT ? port + 1 : 8787;
const web = `http://127.0.0.1:${port}`;
const env = { GINGER_TEST_API_PORT: String(apiPort) };
const hosted = process.env.GINGER_HOSTED === '1';
const systemChromePath = '/usr/bin/google-chrome';
const useSystemChrome = existsSync(systemChromePath);
const macChrome = process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app');

export default defineConfig({
  testDir: __dirname,
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [['list']],
  use: {
    baseURL: web,
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Use native WebGL on a Mac for the two simultaneous 115-page runs.
    launchOptions: macChrome ? { channel: 'chrome' } : {
      ...(useSystemChrome ? { executablePath: systemChromePath } : {}),
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--no-sandbox',
      ],
    },
  },
  webServer: [
    {
      command: 'node apps/worker/scripts/playwright.mjs',
      cwd: repoRoot,
      env,
      url: `http://127.0.0.1:${apiPort}/api/health`,
      // The ordinary dev worker has persistent data and cannot create a finished test room.
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command:
        `pnpm --filter @gingerbread/web exec vite --port ${port} --host 127.0.0.1 --strictPort` +
          (hosted ? ' --mode site' : ''),
      cwd: repoRoot,
      env,
      url: web,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
