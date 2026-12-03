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

import { test, expect, token, api, createVpnTicket, login, settings } from './helpers.mjs';

test('#85: cancelled ticket rejects uploads and hides the upload control', async ({ page }) => {
  const employee = await token();
  const ticket = await createVpnTicket(employee, 'attachment guard');
  expect((await api(employee, `/tickets/${ticket.id}/status`, { to: 'cancelled', note: 'Hủy dữ liệu kiểm thử' }, 'PATCH')).status).toBe(200);
  const upload = await api(employee, `/tickets/${ticket.id}/attachments`, {
    file_name: 'synthetic.txt', content_type: 'text/plain', content_base64: Buffer.from('synthetic').toString('base64'),
  });
  expect(upload.status).toBe(409);
  await login(page);
  await page.goto(`${settings().base}/tickets/${ticket.id}`);
  await expect(page.getByText('Phiếu đã đóng hoặc đã hủy, không thể bổ sung tệp đính kèm. Bạn vẫn có thể tải xuống các tệp an toàn đã có.')).toBeVisible();
  await expect(page.locator('#attachment-upload')).toHaveCount(0);
});
