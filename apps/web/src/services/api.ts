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

import {
  Attachment,
  Category,
  CreateDeviceRequestPayload,
  CreateTicketPayload,
  DeviceRequest,
  HealthResponse,
  KnowledgeArticle,
  MyRequestItem,
  MyRequestKind,
  PaginatedResponse,
  SelfServiceRecord,
  Ticket,
  TicketEvent,
  TicketFilters,
  Team,
  UpdateTicketStatusPayload,
  UserProfile,
} from '../types/api';
import { ensureFreshToken, getAccessToken, expireSession } from './keycloak';
import { fileBase64, fileError } from '../lib/attachments';
import type { AnalyticsSnapshot, AnalyticsAnalysisResult } from '../types/analytics';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export class ApiClientError extends Error {
  statusCode: number;
  messages: string[];

  constructor(statusCode: number, message: string | string[]) {
    const messages = Array.isArray(message) ? message : [message];
    super(messages.join(', ') || `HTTP ${statusCode}`);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.messages = messages;
  }
}

/** Số liệu tổng hợp theo bộ lọc cho trang Báo cáo vận hành (chỉ Quản lý). */
export interface AnalyticsOverview {
  generated_at: string;
  totals: { total: number; open: number; resolved: number; cancelled: number; breached: number; at_risk: number; avg_resolution_hours: number | null };
  devices: { total: number; pending: number; approved: number; rejected: number; fulfilling: number };
  by_status: { key: string; count: number }[];
  by_priority: { key: string; count: number }[];
  by_category: { key: string; count: number }[];
  by_team: { key: string; count: number }[];
}
export function getAnalyticsOverview(filters: ListFilters, signal?: AbortSignal) {
  const query = withFilters(new URLSearchParams(), filters);
  return request<AnalyticsOverview>(`/analytics/overview?${query}`, { signal });
}

export function getAnalyticsEmbed(signal: AbortSignal) {
  return request<{ url: string }>('/analytics/embed', { signal });
}

export function getAnalyticsSummary(signal: AbortSignal) {
  return request<AnalyticsSnapshot>('/analytics/summary', { signal });
}

export function analyzeAnalytics(signal: AbortSignal) {
  return request<AnalyticsAnalysisResult>('/analytics/analysis', {
    method: 'POST', signal: AbortSignal.any([signal, AbortSignal.timeout(145000)]),
  });
}

export async function requestResponse(
  path: string,
  options: RequestInit,
  isPublic = false
): Promise<Response> {
  const headers = new Headers(options.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');

  if (!isPublic) {
    // Refresh token if within 30 seconds of expiry
    const valid = await ensureFreshToken(30);
    const token = getAccessToken();
    if (!valid || !token) {
      expireSession();
      throw new ApiClientError(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    }
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE_URL}${normalizedPath}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      signal: options.signal ?? AbortSignal.timeout(15000),
      headers,
    });
  } catch (error) {
    throw new ApiClientError(0, `Không thể kết nối đến máy chủ API: ${(error as Error).message}`);
  }

  if (!response.ok) {
    if (response.status === 401) expireSession();
    let errorData: unknown = null;
    try {
      errorData = await response.json();
    } catch {
      // response is not json
    }

    if (errorData && typeof errorData === 'object' && 'message' in errorData) {
      const err = errorData as { statusCode?: number; message: string | string[] };
      throw new ApiClientError(response.status, err.message);
    }

    let defaultMsg = `Yêu cầu thất bại với mã trạng thái ${response.status}.`;
    if (response.status === 400) defaultMsg = 'Dữ liệu gửi lên không hợp lệ.';
    if (response.status === 401) defaultMsg = 'Chưa xác thực hoặc phiên làm việc đã hết hạn.';
    if (response.status === 403) defaultMsg = 'Bạn không có quyền thực hiện thao tác này.';
    if (response.status === 404) defaultMsg = 'Tài nguyên yêu cầu không tồn tại.';
    if (response.status === 500) defaultMsg = 'Lỗi hệ thống nội bộ máy chủ.';

    throw new ApiClientError(response.status, defaultMsg);
  }

  return response;
}

async function request<T>(path: string, options: RequestInit = {}, isPublic = false): Promise<T> {
  const response = await requestResponse(path, options, isPublic);
  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
}

// ----------------------------------------------------------------------------
// API Endpoints
// ----------------------------------------------------------------------------

/**
 * Public health check endpoint
 * GET /api/health
 */
export async function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/health', { method: 'GET' }, true);
}

/**
 * User profile endpoint
 * GET /api/me
 */
export async function getMe(): Promise<UserProfile> {
  return request<UserProfile>('/me', { method: 'GET' });
}

/**
 * Categories endpoint
 * GET /api/categories
 */
export async function getCategories(): Promise<{ data: Category[] }> {
  return request<{ data: Category[] }>('/categories', { method: 'GET' });
}

/** W5-08: bài Wiki gợi ý cho danh mục. GET /api/categories/:id/articles */
export async function getCategoryArticles(categoryId: string): Promise<{ data: KnowledgeArticle[] }> {
  return request<{ data: KnowledgeArticle[] }>(`/categories/${encodeURIComponent(categoryId)}/articles`, { method: 'GET' });
}

/** W5-08: ghi một lượt "Đã tự xử lý được" (không tạo ticket). POST /api/self-service */
export async function recordSelfService(categoryId: string, articleId: string): Promise<SelfServiceRecord> {
  return request<SelfServiceRecord>('/self-service', {
    method: 'POST',
    body: JSON.stringify({ category_id: categoryId, article_id: articleId }),
  });
}

/**
 * Tickets list endpoint
 * GET /api/tickets?limit=25&offset=0
 */
export async function getTickets(
  limit = 25,
  offset = 0,
  filters: TicketFilters = {}
): Promise<PaginatedResponse<Ticket>> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  return request<PaginatedResponse<Ticket>>(
    `/tickets?${query}`,
    { method: 'GET' }
  );
}

export function getTeams(): Promise<{ data: Team[] }> {
  return request('/teams', { method: 'GET' });
}

export function claimTicket(id: string): Promise<Ticket> {
  return request(`/tickets/${encodeURIComponent(id)}/claim`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

/**
 * Single ticket detail endpoint
 * GET /api/tickets/:id
 */
export async function getTicketById(id: string): Promise<Ticket> {
  return request<Ticket>(`/tickets/${encodeURIComponent(id)}`, { method: 'GET' });
}

/**
 * Ticket event timeline endpoint
 * GET /api/tickets/:id/events
 */
export async function getTicketEvents(id: string): Promise<{ data: TicketEvent[] }> {
  return request<{ data: TicketEvent[] }>(
    `/tickets/${encodeURIComponent(id)}/events`,
    { method: 'GET' }
  );
}

/**
 * Create ticket endpoint
 * POST /api/tickets
 */
export async function createTicket(payload: CreateTicketPayload): Promise<Ticket> {
  return request<Ticket>('/tickets', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getAttachments(id: string): Promise<{ data: Attachment[] }> {
  return request(`/tickets/${encodeURIComponent(id)}/attachments`);
}
export async function uploadAttachment(id: string, file: File): Promise<Attachment> {
  const error = fileError(file);
  if (error) throw new ApiClientError(422, error);
  return request(`/tickets/${encodeURIComponent(id)}/attachments`, {
    method: 'POST', signal: AbortSignal.timeout(60000),
    body: JSON.stringify({ file_name: file.name, content_type: file.type, content_base64: await fileBase64(file) }),
  });
}
export function getAttachmentDownload(id: string): Promise<{ url: string; expires_at: string }> {
  return request(`/attachments/${encodeURIComponent(id)}/download-url`, { method: 'POST' });
}
/** Cấp liên kết đã ký, ngắn hạn để tải biên bản bàn giao thiết bị (ADR 0009). */
export function getDeviceHandoverDownload(id: string): Promise<{ url: string; expires_at: string }> {
  return request(`/device-requests/${encodeURIComponent(id)}/handover-url`, { method: 'POST' });
}

/**
 * Ticket status transition endpoint
 * PATCH /api/tickets/:id/status
 */
export async function updateTicketStatus(
  id: string,
  payload: UpdateTicketStatusPayload
): Promise<Ticket> {
  return request<Ticket>(`/tickets/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/**
 * Device requests list endpoint
 * GET /api/device-requests?limit=25&offset=0
 */
export interface ListFilters { [key: string]: string | undefined }
const withFilters = (query: URLSearchParams, filters?: ListFilters) => {
  for (const [key, value] of Object.entries(filters ?? {})) if (value) query.set(key, value);
  return query;
};

export async function getDeviceRequests(
  limit = 25,
  offset = 0,
  filters?: ListFilters
): Promise<PaginatedResponse<DeviceRequest>> {
  const query = withFilters(new URLSearchParams({ limit: String(limit), offset: String(offset) }), filters);
  return request<PaginatedResponse<DeviceRequest>>(`/device-requests?${query}`, { method: 'GET' });
}

/**
 * "Phiếu của tôi": phiếu hỗ trợ và yêu cầu thiết bị do chính người dùng gửi.
 * GET /api/my-requests?limit=25&offset=0&kind=ticket|device
 */
export async function getMyRequests(
  limit = 25,
  offset = 0,
  kind?: MyRequestKind,
  filters?: ListFilters
): Promise<PaginatedResponse<MyRequestItem>> {
  const query = withFilters(new URLSearchParams({ limit: String(limit), offset: String(offset) }), filters);
  if (kind) query.set('kind', kind);
  return request<PaginatedResponse<MyRequestItem>>(`/my-requests?${query}`, { method: 'GET' });
}
export function getRequests(limit = 25, offset = 0, kind?: MyRequestKind, filters?: ListFilters): Promise<PaginatedResponse<MyRequestItem>> {
  const query = withFilters(new URLSearchParams({limit:String(limit),offset:String(offset)}), filters);
  if (kind) query.set('kind',kind);
  return request(`/requests?${query}`, {method:'GET'});
}
export function getDeviceApprovals(limit = 25, offset = 0, filters?: ListFilters): Promise<PaginatedResponse<DeviceRequest>> {
  const query = withFilters(new URLSearchParams({limit:String(limit),offset:String(offset)}), filters);
  return request(`/device-requests/approvals?${query}`, {method:'GET'});
}
export function decideDeviceRequest(id: string, to: 'approved'|'rejected', note: string): Promise<DeviceRequest> {
  return request(`/device-requests/${encodeURIComponent(id)}/decision`, {method:'POST',body:JSON.stringify({to,note:note.trim() || undefined,expected_status:'pending'})});
}

/**
 * Create device request endpoint
 * POST /api/device-requests
 */
export async function createDeviceRequest(
  payload: CreateDeviceRequestPayload
): Promise<DeviceRequest> {
  return request<DeviceRequest>('/device-requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
