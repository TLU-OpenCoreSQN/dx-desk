// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Copyright 2026 TLU-OpenCoreSQN (https://github.com/TLU-OpenCoreSQN/dx-desk)
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { randomUUID } from 'node:crypto';
import { test, expect, settings, token, api, login, subject, proof } from './helpers.mjs';

test('#79: lost confirm response reconciles authoritative applied proposal once', async ({ page }) => {
  settings(true); // Fail before any writes if the full-profile signing key is absent.
  const employee = await token();
  const owner = subject(employee);
  const signed = (path, scope, body) => api(employee, path, body, 'POST', { 'X-DXDesk-Assistant-Proof': proof(owner, scope, body) });
  // This test exercises manual confirmation, independently of the saved/default mode.
  const created = await api(employee, '/assistant-sessions', { agent_mode: 'confirm' });
  expect(created.status).toBe(201);
  const session = created.data.id, turn = randomUUID(), proposalId = randomUUID();
  const title = `[SYNTHETIC E2E] confirm ${randomUUID()}`;
  expect((await signed(`/assistant-sessions/${session}/turns/start`, `start:${session}`, { request_id: turn, question: 'Tạo phiếu lỗi VPN' })).status).toBe(200);
  expect((await signed(`/assistant-sessions/${session}/turns/${turn}/finish`, `finish:${session}:${turn}`, {
    answer: 'Đề xuất tạo phiếu.', status: 'complete', metadata: { steps: [], sources: [], proposal: {
      id: proposalId, label: 'Tạo phiếu hỗ trợ', tool: 'create_ticket', status: 'pending',
      expires_at: new Date(Date.now() + 300_000).toISOString(),
      fields: { title, description: 'Phiếu giả lập cho kiểm thử E2E.', category: 'vpn',
        fields: JSON.stringify({ client_version: 'OpenVPN Connect 4.2', error_message: 'Connection timeout' }) },
    } },
  })).status).toBe(200);
  await login(page);
  await page.goto(`${settings().base}/tro-ly?chat=${session}`);
  let confirmations = 0, committedStatus;
  await page.route('**/api/assistant/confirm', async route => {
    confirmations++;
    const response = await route.fetch({ maxRedirects: 0, maxRetries: 0 });
    committedStatus = response.status();
    await route.abort('connectionreset');
  });
  // No model request is needed: seed a signed proposal, then exercise only confirmation.
  await page.route('**/api/assistant/chat', route => route.abort());
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  const link = page.getByRole('link', { name: 'Xem phiếu vừa tạo' });
  await expect(link).toHaveCount(1);
  await expect(link).toBeVisible();
  expect(committedStatus).toBe(200);
  expect(confirmations).toBe(1);
  await expect(page.getByRole('button', { name: 'Xác nhận', exact: true })).toHaveCount(0);
  await expect(page.getByText('Đề xuất đã hết hạn.')).toHaveCount(0);
  const detail = await api(employee, `/assistant-sessions/${session}`);
  const proposal = detail.data.turns.find(item => item.id === turn).metadata.proposal;
  expect(proposal.status).toBe('applied');
  await expect(link).toHaveAttribute('href', `/tickets/${proposal.result.ticket_id}`);
  const found = await api(employee, '/assistant-tools/similar_tickets', { query: title });
  expect(found.status).toBe(200);
  expect(found.data.data.filter(item => item.title === title)).toHaveLength(1);
});
