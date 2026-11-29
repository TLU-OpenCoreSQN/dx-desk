// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, token, api, createVpnTicket, login, settings } from './helpers.mjs';

test('#84: cancellation requires a reason in API and browser', async ({ page }) => {
  const employee = await token();
  const ticket = await createVpnTicket(employee, 'reason required');
  // The DTO rejects blank notes (400); the state machine rejects missing or short ones (422).
  for (const [note, status] of [[undefined, 422], ['', 400], ['    ', 400], ['abcd', 422]]) {
    expect((await api(employee, `/tickets/${ticket.id}/status`, { to: 'cancelled', ...(note === undefined ? {} : { note }) }, 'PATCH')).status,
      `note=${JSON.stringify(note)}`).toBe(status);
  }
  await login(page);
  await page.goto(`${settings().base}/tickets/${ticket.id}`);
  await page.getByRole('button', { name: 'Hủy phiếu', exact: true }).click();
  const submit = page.getByRole('button', { name: 'Hủy phiếu này', exact: true });
  await submit.click();
  await expect(page.locator('#transition-note-error')).toHaveText('Lý do hủy cần ít nhất 5 ký tự.');
  await expect(page.locator('#transition-note')).toBeFocused();
  await page.getByLabel(/Lý do hủy/).fill('Sự cố đã tự hết sau khi khởi động lại');
  await submit.click();
  await expect.poll(async () => (await api(employee, `/tickets/${ticket.id}`)).data?.status).toBe('cancelled');
});
