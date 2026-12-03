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

import { ComponentType } from 'react';
import {
  Archive,
  CheckCircle2,
  Inbox,
  MessageSquare,
  ShieldQuestion,
  Tags,
  UserCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { TicketPriority, UserRole } from '../types/api';

export type StatusIcon = ComponentType<{ className?: string }>;

export type TicketStatus =
  | 'new'
  | 'triaged'
  | 'assigned'
  | 'in_progress'
  | 'waiting_user'
  | 'pending_approval'
  | 'resolved'
  | 'closed'
  | 'cancelled';

export const TICKET_STATUSES: TicketStatus[] = [
  'new',
  'triaged',
  'assigned',
  'in_progress',
  'waiting_user',
  'pending_approval',
  'resolved',
  'closed',
  'cancelled',
];

export const STATUS_LABELS: Record<TicketStatus, string> = {
  new: 'Mới tạo',
  triaged: 'Đã phân loại',
  assigned: 'Đã phân công',
  in_progress: 'Đang xử lý',
  waiting_user: 'Chờ phản hồi',
  pending_approval: 'Chờ phê duyệt',
  resolved: 'Đã giải quyết',
  closed: 'Đã đóng',
  cancelled: 'Đã hủy',
};

export const STATUS_ICONS: Record<TicketStatus, StatusIcon> = {
  new: Inbox,
  triaged: Tags,
  assigned: UserCheck,
  in_progress: Wrench,
  waiting_user: MessageSquare,
  pending_approval: ShieldQuestion,
  resolved: CheckCircle2,
  closed: Archive,
  cancelled: XCircle,
};

/**
 * Màu theo ý nghĩa, dùng token trạng thái chung với Badge: xanh dương = thông tin/đang chạy,
 * hổ phách = cần chú ý, tím = chờ phê duyệt, xanh lá = hoàn tất, xám = trung tính/kết thúc.
 * Đỏ để dành cho lỗi và quá hạn SLA, nên "Đã hủy" là trung tính.
 */
const tone = (name: 'info' | 'neutral' | 'warning' | 'pending' | 'success') => ({
  badge: `bg-status-${name}-bg text-status-${name} border-status-${name}-border`,
  timeline: `bg-status-${name}-bg text-status-${name}`,
});
export const STATUS_TONES: Record<TicketStatus, { badge: string; timeline: string }> = {
  new: tone('info'),
  triaged: tone('neutral'),
  assigned: tone('neutral'),
  in_progress: tone('info'),
  waiting_user: tone('warning'),
  pending_approval: tone('pending'),
  resolved: tone('success'),
  closed: tone('neutral'),
  cancelled: tone('neutral'),
};

/** Đồ thị chuyển tiếp hợp lệ (máy trạng thái), độc lập với vai trò. */
export const STATUS_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  new: ['triaged', 'cancelled', 'pending_approval'],
  triaged: ['assigned', 'cancelled'],
  assigned: ['in_progress', 'pending_approval', 'cancelled'],
  in_progress: ['waiting_user', 'resolved', 'pending_approval'],
  waiting_user: ['in_progress', 'cancelled'],
  pending_approval: ['assigned', 'new'],
  resolved: ['closed', 'in_progress'],
  closed: [],
  cancelled: [],
};

export interface TransitionEdge {
  from: TicketStatus;
  to: TicketStatus;
  label: string;
  roles: UserRole[];
  requesterOnly?: boolean;
  resolutionNoteRequired?: boolean;
  hint?: string;
}

/** Cạnh được hiển thị theo vai trò - tập con của STATUS_TRANSITIONS (hợp đồng tuần 3). */
export const TRANSITION_EDGES: TransitionEdge[] = [
  { from: 'new', to: 'triaged', label: 'Phân loại phiếu', roles: ['Agent', 'Manager'] },
  { from: 'new', to: 'cancelled', label: 'Hủy phiếu', roles: ['Employee', 'Agent', 'Manager'], requesterOnly: true },
  { from: 'new', to: 'cancelled', label: 'Hủy phiếu', roles: ['Agent', 'Manager'] },
  { from: 'new', to: 'pending_approval', label: 'Chuyển chờ phê duyệt', roles: ['Agent', 'Manager'] },
  { from: 'triaged', to: 'assigned', label: 'Phân công xử lý', roles: ['Agent', 'Manager'] },
  { from: 'triaged', to: 'cancelled', label: 'Hủy phiếu', roles: ['Employee', 'Agent', 'Manager'], requesterOnly: true },
  { from: 'triaged', to: 'cancelled', label: 'Hủy phiếu', roles: ['Agent', 'Manager'] },
  { from: 'assigned', to: 'in_progress', label: 'Bắt đầu xử lý', roles: ['Agent', 'Manager'] },
  { from: 'assigned', to: 'pending_approval', label: 'Chuyển chờ phê duyệt', roles: ['Agent', 'Manager'] },
  { from: 'assigned', to: 'cancelled', label: 'Hủy phiếu', roles: ['Employee', 'Agent', 'Manager'], requesterOnly: true },
  { from: 'assigned', to: 'cancelled', label: 'Hủy phiếu', roles: ['Agent', 'Manager'] },
  { from: 'in_progress', to: 'pending_approval', label: 'Chuyển chờ phê duyệt', roles: ['Agent', 'Manager'] },
  { from: 'waiting_user', to: 'cancelled', label: 'Hủy phiếu', roles: ['Employee', 'Agent', 'Manager'], requesterOnly: true },
  { from: 'waiting_user', to: 'cancelled', label: 'Hủy phiếu', roles: ['Agent', 'Manager'] },
  { from: 'resolved', to: 'in_progress', label: 'Mở lại để xử lý', roles: ['Agent', 'Manager'] },
  { from: 'resolved', to: 'in_progress', label: 'Chưa khắc phục được', roles: ['Employee', 'Agent', 'Manager'], requesterOnly: true,
    hint: 'Gửi lại trong 7 ngày kể từ khi giải quyết. Kỹ thuật viên và hạn SLA được giữ nguyên; cần lý do cụ thể.' },
  {
    from: 'in_progress',
    to: 'waiting_user',
    label: 'Chờ người dùng phản hồi',
    roles: ['Agent', 'Manager'],
    hint: 'Ghi rõ bạn cần người tạo phiếu bổ sung thông tin gì.',
  },
  {
    from: 'in_progress',
    to: 'resolved',
    label: 'Đánh dấu đã giải quyết',
    roles: ['Agent', 'Manager'],
    resolutionNoteRequired: true,
  },
  {
    from: 'waiting_user',
    to: 'in_progress',
    label: 'Phản hồi, tiếp tục xử lý',
    roles: ['Employee', 'Agent', 'Manager'],
    requesterOnly: true,
  },
  { from: 'waiting_user', to: 'in_progress', label: 'Tiếp tục xử lý', roles: ['Agent', 'Manager'] },
  {
    from: 'pending_approval',
    to: 'assigned',
    label: 'Duyệt và chuyển vào xử lý',
    roles: ['Agent', 'Manager'],
  },
  {
    from: 'pending_approval',
    to: 'new',
    label: 'Từ chối yêu cầu',
    roles: ['Manager'],
    hint: 'Nêu lý do từ chối để người tạo phiếu nắm rõ.',
  },
  {
    from: 'resolved',
    to: 'closed',
    label: 'Xác nhận đã hài lòng, đóng phiếu',
    roles: ['Employee', 'Agent', 'Manager'],
    requesterOnly: true,
  },
];

export const RESOLUTION_NOTE_MIN = 5;
export const RESOLUTION_NOTE_MAX = 2000;

export function isTicketStatus(value: string): value is TicketStatus {
  return (TICKET_STATUSES as string[]).includes(value);
}

export function statusLabel(status: string): string {
  return isTicketStatus(status) ? STATUS_LABELS[status] : status;
}

export function isTransitionAllowed(from: string, to: string): boolean {
  return isTicketStatus(from) && isTicketStatus(to) && STATUS_TRANSITIONS[from].includes(to);
}

export function getAllowedTransitions(
  status: string,
  roles: UserRole[],
  context: { isRequester?: boolean; canRequesterReopen?: boolean } = {}
): TransitionEdge[] {
  if (!isTicketStatus(status)) return [];
  const actions: TransitionEdge[] = [];
  for (const edge of TRANSITION_EDGES) {
    if (edge.from !== status) continue;
    if (!edge.roles.some((role) => roles.includes(role))) continue;
    if (edge.requesterOnly && context.isRequester !== true) continue;
    if (edge.requesterOnly && edge.from === 'resolved' && edge.to === 'in_progress' && !context.canRequesterReopen) continue;
    if (actions.some((a) => a.to === edge.to)) continue;
    actions.push(edge);
  }
  return actions;
}

export function canChoosePriority(priority: TicketPriority, roles: UserRole[]): boolean {
  return priority !== 'critical' || roles.includes('Manager');
}

export const REQUESTER_REOPEN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export function withinRequesterReopenWindow(resolvedAt: string | null | undefined, now = Date.now()): boolean {
  if (typeof resolvedAt !== 'string') return false;
  const resolved = Date.parse(resolvedAt);
  return Number.isFinite(resolved) && now >= resolved && now <= resolved + REQUESTER_REOPEN_WINDOW_MS;
}

export function validateResolutionNote(value: string): string | null {
  const length = value.trim().length;
  if (length < RESOLUTION_NOTE_MIN) {
    return `Mô tả cách giải quyết quá ngắn (tối thiểu ${RESOLUTION_NOTE_MIN} ký tự, hiện tại: ${length}).`;
  }
  if (length > RESOLUTION_NOTE_MAX) {
    return `Mô tả cách giải quyết quá dài (tối đa ${RESOLUTION_NOTE_MAX} ký tự, hiện tại: ${length}).`;
  }
  return null;
}
