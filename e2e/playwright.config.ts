import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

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
    baseURL: 'http://127.0.0.1:5173',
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
      command:
        'pnpm --filter @gingerbread/worker exec wrangler dev --port 8787 --ip 127.0.0.1 ' +
        (hosted ? '--config wrangler.site.toml --persist-to /tmp/gingerbread-e2e-site' : '--persist-to /tmp/gingerbread-e2e-wrangler'),
      cwd: repoRoot,
      url: 'http://127.0.0.1:8787/api/health',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command:
        'pnpm --filter @gingerbread/web exec vite --port 5173 --host 127.0.0.1 --strictPort' +
          (hosted ? ' --mode site' : ''),
      cwd: repoRoot,
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
