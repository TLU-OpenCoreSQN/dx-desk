// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  testDir: './e2e-plan', testMatch: /.*\.spec\.mjs/,
  workers: 1, retries: 0, timeout: 120_000, expect: { timeout: 15_000 },
  outputDir: fileURLToPath(new URL('../../.local/reports/e2e-plan-artifacts', import.meta.url)),
  reporter: [['list'], ['./e2e-plan/report-json.mjs']],
  use: { trace: 'off', video: 'off', screenshot: 'off', locale: 'vi-VN' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], serviceWorkers: 'block' } }],
});
