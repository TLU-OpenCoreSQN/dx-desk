// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { requestResponse } from '../../services/api';

export type NotificationGroup = 'ticket' | 'sla' | 'device' | 'account';
export interface AppNotification {
  id: string; kind: string; title: string; subject: string | null;
  ticket_id: string | null; request_id: string | null; created_at: string; read: boolean; read_at: string | null;
}
export interface NotificationPage { data: AppNotification[]; total: number; limit: number; offset: number }

export const GROUP_LABELS: Record<NotificationGroup, string> = {
  ticket: 'Phiếu', sla: 'SLA', device: 'Thiết bị', account: 'Tài khoản',
};

/** Trang đích khi bấm vào một thông báo. */
export function notificationLink(item: Pick<AppNotification, 'ticket_id' | 'request_id' | 'kind'>): string {
  if (item.ticket_id) return `/tickets/${item.ticket_id}`;
  if (item.request_id) return '/device-requests';
  if (item.kind === 'account_changed') return '/nhap-nhan-vien';
  return '/';
}

export async function listNotifications(params: { unread?: boolean; group?: NotificationGroup; limit?: number; offset?: number } = {}, signal?: AbortSignal): Promise<NotificationPage> {
  const query = new URLSearchParams();
  if (params.unread) query.set('unread', '1');
  if (params.group) query.set('group', params.group);
  if (params.limit) query.set('limit', String(params.limit));
  if (params.offset) query.set('offset', String(params.offset));
  const suffix = query.toString();
  return (await requestResponse(`/notifications${suffix ? `?${suffix}` : ''}`, { signal })).json();
}
export async function unreadCount(signal?: AbortSignal): Promise<number> {
  return (await (await requestResponse('/notifications/unread-count', { signal })).json()).count;
}
export async function markRead(id: string): Promise<void> {
  await requestResponse(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
}
export async function markAllRead(): Promise<void> {
  await requestResponse('/notifications/read-all', { method: 'POST' });
}

/** "2 phút trước", "hôm qua"… */
export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return 'vừa xong';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'hôm qua' : `${days} ngày trước`;
}
