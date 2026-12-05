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

export type UserRole = 'Employee' | 'Agent' | 'Manager' | 'Admin';

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
}

export interface UserProfile {
  id: string;
  username: string;
  roles: UserRole[];
  assistant_enabled?: boolean;
  employee_import_enabled?: boolean;
}

export interface RequirementField {
  key: string;
  label: string;
  required: boolean;
  /** Ví dụ trong ô nhập, khai báo trong cấu hình doanh nghiệp (không bắt buộc). */
  placeholder?: string;
  /** Dòng giải thích ngắn dưới ô nhập, khai báo trong cấu hình doanh nghiệp (không bắt buộc). */
  hint?: string;
}

export interface Category {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  requirement_fields?: RequirementField[] | null;
}

/** W5-08: bài Wiki.js gợi ý theo danh mục; url null khi máy chủ chưa cấu hình Wiki.js. */
export interface KnowledgeArticle {
  id: string;
  slug: string;
  title: string;
  summary: string;
  url: string | null;
}

export interface SelfServiceRecord {
  id: string;
  category_id: string;
  article_id: string;
  created_at: string;
}

export type TicketPriority = 'low' | 'normal' | 'high' | 'critical';

export interface Ticket {
  id: string;
  requester_id: string;
  category_id: string;
  title: string;
  description: string;
  priority: TicketPriority;
  status: string;
  assigned_to: string | null;
  assigned_team_id?: string | null;
  team_name?: string | null;
  requester_name?: string | null;
  assignee_name?: string | null;
  sla_due_at?: string | null;
  sla_paused_ms?: number | string;
  waiting_since?: string | null;
  sla_breached?: boolean;
  sla_breached_at?: string | null;
  ticket_version?: number;
  created_at: string;
  updated_at: string;
  request_fields?: Record<string, unknown>;
  resolution_note?: string | null;
  resolved_at?: string | null;
}

export interface TicketEvent {
  id: string;
  ticket_id: string;
  actor_id: string | null;
  actor_type?: 'user' | 'system' | 'ai';
  actor_name?: string | null;
  event_type: string;
  payload: Record<string, unknown> | null;
  created_at: string;
}

export interface Attachment {
  id: string;
  ticket_id: string;
  file_name: string;
  content_type: string;
  size_bytes: number | string;
  scan_status: 'pending' | 'clean' | 'infected' | 'failed';
  created_at: string;
}

export interface CreateTicketPayload {
  category_id: string;
  title: string;
  description: string;
  priority?: TicketPriority;
  fields?: Record<string, string>;
}

export interface UpdateTicketStatusPayload {
  to: string;
  note?: string;
  resolution_note?: string;
  expected_version?: number;
}

export type TicketQueue = 'my_open' | 'team_unassigned' | 'team_assigned' | 'pending_approval';

/** Bộ lọc phía máy chủ của GET /api/tickets (xem docs/api/contract.md): áp dụng trên toàn bộ dữ liệu, không chỉ trang đang xem. */
export interface TicketFilters {
  queue?: TicketQueue;
  status?: string;
  team_id?: string;
  assignee_id?: string;
  /** Tìm theo tiêu đề, mô tả, mã phiếu, người yêu cầu, người phụ trách hoặc nhóm. */
  q?: string;
  priority?: TicketPriority;
  sla?: 'breached' | 'at_risk';
  category_id?: string;
  /** Ngày tạo từ / đến (YYYY-MM-DD, múi giờ Việt Nam). */
  created_from?: string;
  created_to?: string;
  /** newest (mặc định) hoặc sla_due: quá hạn, sắp quá hạn, đang chạy, tạm dừng. */
  sort?: 'newest' | 'sla_due';
}

export interface Team {
  id: string;
  name: string;
  active: boolean;
  members: { user_id: string; display_name: string; active: boolean }[];
}

export type DeviceType = 'laptop' | 'monitor' | 'keyboard' | 'mouse' | 'other';

export interface DeviceRequest {
  id: string;
  requester_id: string;
  requester_name?: string | null;
  device_type: DeviceType;
  /** Tên cụ thể, chỉ có với "Thiết bị khác" (migration 040). */
  device_name?: string | null;
  reason: string;
  quantity: number;
  status: string;
  created_at: string;
  // W5-02 (migration 018): đơn vị lấy từ JWT và dấu vết từng bước duyệt.
  department?: string;
  decided_by?: string | null;
  decided_at?: string | null;
  decision_note?: string | null;
  prepared_at?: string | null;
  handed_over_at?: string | null;
}

export interface CreateDeviceRequestPayload {
  device_type: DeviceType;
  /** Bắt buộc khi device_type là 'other'. */
  device_name?: string;
  reason: string;
  quantity?: number;
}

/** Một dòng của "Phiếu của tôi" (GET /api/my-requests): phiếu hỗ trợ hoặc yêu cầu thiết bị. */
export type MyRequestKind = 'ticket' | 'device';
export interface MyRequestItem {
  kind: MyRequestKind;
  id: string;
  status: string;
  created_at: string;
  updated_at: string;
  title: string | null;
  priority: TicketPriority | null;
  category_name: string | null;
  device_type: DeviceType | null;
  device_name?: string | null;
  quantity: number | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  limit: number;
  offset: number;
  total?: number;
}

export interface ApiErrorResponse {
  statusCode: number;
  message: string | string[];
}
