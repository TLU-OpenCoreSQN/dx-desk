// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  outputDir: fileURLToPath(new URL('../../.local/reports/e2e-artifacts', import.meta.url)),
  reporter: [['list'], ['html', { outputFolder: fileURLToPath(new URL('../../.local/reports/e2e-html', import.meta.url)), open: 'never' }]],
  // Local demo artifacts may contain credentials. Never publish them.
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure', video: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], serviceWorkers: 'block' } }],
});
