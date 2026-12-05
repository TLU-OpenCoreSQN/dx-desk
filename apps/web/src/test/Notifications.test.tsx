// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { NotificationBell } from '../components/layout/NotificationBell';
import * as api from '../modules/core/notificationsApi';

const item = (over: Partial<api.AppNotification> = {}): api.AppNotification => ({
  id: 'n1', kind: 'ticket_assigned', title: 'Bạn được giao xử lý một phiếu', subject: 'Máy in hỏng',
  ticket_id: 't1', request_id: null, created_at: new Date().toISOString(), read: false, read_at: null, ...over,
});

afterEach(() => vi.restoreAllMocks());

describe('notification helpers', () => {
  it('links to the ticket, the device page or the account page', () => {
    expect(api.notificationLink({ ticket_id: 'abc', request_id: null, kind: 'ticket_status' })).toBe('/tickets/abc');
    expect(api.notificationLink({ ticket_id: null, request_id: 'r', kind: 'device_created' })).toBe('/device-requests');
    expect(api.notificationLink({ ticket_id: null, request_id: null, kind: 'account_changed' })).toBe('/nhap-nhan-vien');
  });
  it('formats relative time in Vietnamese', () => {
    const now = Date.parse('2026-12-05T12:00:00Z');
    expect(api.timeAgo('2026-12-05T11:59:40Z', now)).toBe('vừa xong');
    expect(api.timeAgo('2026-12-05T11:58:00Z', now)).toBe('2 phút trước');
    expect(api.timeAgo('2026-12-05T09:00:00Z', now)).toBe('3 giờ trước');
    expect(api.timeAgo('2026-12-04T10:00:00Z', now)).toBe('hôm qua');
  });
});

describe('NotificationBell', () => {
  it('shows the unread count and marks one notification read on click', async () => {
    vi.spyOn(api, 'unreadCount').mockResolvedValue(3);
    vi.spyOn(api, 'listNotifications').mockResolvedValue({ data: [item()], total: 1, limit: 8, offset: 0 });
    const mark = vi.spyOn(api, 'markRead').mockResolvedValue();
    render(<MemoryRouter><NotificationBell /></MemoryRouter>);
    const bell = await screen.findByRole('button', { name: 'Thông báo, 3 chưa đọc' });
    fireEvent.click(bell);
    fireEvent.click(await screen.findByText('Bạn được giao xử lý một phiếu'));
    await waitFor(() => expect(mark).toHaveBeenCalledWith('n1'));
    expect(await screen.findByRole('button', { name: 'Thông báo, 2 chưa đọc' })).toBeTruthy();
  });

  it('marks everything read and handles an empty list', async () => {
    vi.spyOn(api, 'unreadCount').mockResolvedValue(1);
    vi.spyOn(api, 'listNotifications').mockResolvedValue({ data: [], total: 0, limit: 8, offset: 0 });
    const all = vi.spyOn(api, 'markAllRead').mockResolvedValue();
    render(<MemoryRouter><NotificationBell /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Thông báo, 1 chưa đọc' }));
    expect(await screen.findByText('Chưa có thông báo nào.')).toBeTruthy();
    fireEvent.click(screen.getByText('Đánh dấu đã đọc hết'));
    await waitFor(() => expect(all).toHaveBeenCalled());
    expect(await screen.findByRole('button', { name: 'Thông báo' })).toBeTruthy();
  });
});
