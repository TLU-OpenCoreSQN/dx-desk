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
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get,
  NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query,
  Req, ServiceUnavailableException, UnprocessableEntityException, UseGuards,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { AuthRequest, JwtGuard, type UserClaims } from './auth';
import { Database } from './database';
import { scanWithClamd } from './clamd';
import { assistantEnabled } from './config';
import { canImportEmployees } from './employee-import';
import { deleteObject, putObject } from './seaweedfs';
import {
  ALLOWED_CONTENT_TYPES, CreateDeviceRequest, DecideDeviceRequest, CreateTicket, ListQuery,
  MAX_ATTACHMENT_BYTES, MyRequestsQuery, DeviceListQuery, UpdateTicketStatus, UploadAttachment,
} from './dto';
import { TransitionViolation, validateTransition } from './state-machine';
import { activeRoles, checkRequirementFields, criticalViolation, initialStatusFor } from './rules';
import { TicketListQuery } from './dto-week4';
import { TICKET_SELECT } from './week4';
import { dayFrom, dayTo, likePattern, searchClause, SLA_AT_RISK, SLA_BREACHED, TICKET_ORDER } from './ticket-list';

export async function createUserDeviceRequest(client:PoolClient,body:CreateDeviceRequest){
  const name = body.device_type === 'other' ? body.device_name?.trim() || null : null;
  return (await client.query(`INSERT INTO public.device_requests(device_type, device_name, reason, quantity)
    VALUES ($1, $2, $3, $4) RETURNING *`,[body.device_type,name,body.reason,body.quantity??1])).rows[0];
}

@Controller('api')
export class HealthController {
  constructor(private readonly db: Database) {}
  @Get('health')
  async health() {
    try { await this.db.pool.query('SELECT 1'); }
    catch { throw new ServiceUnavailableException('Cơ sở dữ liệu chưa sẵn sàng.'); }
    return { status: 'ok', service: 'dx-desk-api', version: '0.5.0' };
  }
}

/** Map vi phạm máy trạng thái (từ state-machine.ts) sang exception HTTP. */
function transitionException(violation: TransitionViolation) {
  switch (violation.status) {
    case 403: return new ForbiddenException(violation.message);
    case 409: return new ConflictException(violation.message);
    default: return new UnprocessableEntityException(violation.message);
  }
}

/** SQLSTATE do trigger private.guard_ticket_update() raise — thông báo cố định tiếng Việt, không lộ SQL. */
export function workflowExceptionForCode(code?: string): { status: number; message: string } | null {
  if (code === 'PT404') return { status: 404, message: 'Không tìm thấy yêu cầu hoặc sự kiện.' };
  if (code === 'PT409') return { status: 409, message: 'Yêu cầu đã được nhận hoặc trạng thái không còn phù hợp.' };
  if (code === '45004') return { status: 422, message: 'Cần lý do từ chối từ 5 đến 2000 ký tự.' };
  if (code === '45005') return { status: 422, message: 'Chưa có nhóm xử lý hoạt động cho danh mục này.' };
  if (code === '45008') return { status: 422, message: 'Cần ghi lý do hoặc nội dung trao đổi từ 5 đến 2000 ký tự.' };
  if (code === '45006') return { status: 422, message: 'Cần lý do chưa khắc phục từ 5 đến 2000 ký tự.' };
  if (code === '45009') return { status: 409, message: 'Phiếu đã đóng hoặc đã hủy nên không thêm tệp được.' };
  if (code === '45007') return { status: 422, message: 'Người tạo chỉ được gửi lại trong 7 ngày kể từ khi phiếu được giải quyết.' };
  if (code === 'PT400') {
    return { status: 400, message: 'Giá trị trường biểu mẫu không hợp lệ với danh mục đã chọn.' };
  }
  if (code === 'PT422') {
    return { status: 422, message: 'Thiếu trường bắt buộc theo danh mục.' };
  }
  if (code === '45001') {
    return { status: 422, message: 'Chuyển trạng thái không hợp lệ với quy trình xử lý yêu cầu.' };
  }
  if (code === '45002') {
    return { status: 403, message: 'Vai trò của bạn không được phép chuyển yêu cầu sang trạng thái này.' };
  }
  if (code === '45003') {
    return { status: 422, message: 'Cần ghi chú kết quả xử lý (5–2000 ký tự) trước khi đánh dấu yêu cầu đã xử lý.' };
  }
  // W5-02: luồng duyệt đề nghị cấp thiết bị (migration 018).
  if (code === '45011') {
    return { status: 422, message: 'Chuyển trạng thái không hợp lệ với quy trình duyệt đề nghị thiết bị.' };
  }
  if (code === '45012') {
    return { status: 403, message: 'Chỉ quản lý trực tiếp hoặc bộ phận IT được thực hiện bước này.' };
  }
  if (code === '45013') {
    return { status: 422, message: 'Cần ghi lý do từ chối (5–2000 ký tự).' };
  }
  if (code === '45015') {
    return { status: 409, message: 'Đề nghị chưa được bàn giao nên chưa có biên bản.' };
  }
  if (code === '45014') {
    return { status: 422, message: 'Tài khoản chưa được gán đơn vị nên chưa gửi được đề nghị thiết bị. Liên hệ quản trị hệ thống.' };
  }
  return null;
}

export async function createUserTicket(client: PoolClient, claims: UserClaims, body: CreateTicket) {
  const roles = activeRoles(claims.realm_access.roles);
  // W3-02 rule 2: critical chỉ Manager (API layer; RLS vẫn là lớp phòng thủ cuối).
  const critical = criticalViolation(roles, body.priority);
  if (critical) throw new ForbiddenException(critical);
  const category = (await client.query(
    'SELECT code, requirement_fields FROM public.categories WHERE id = $1 AND active',
    [body.category_id],
  )).rows[0] as { code: string; requirement_fields: unknown } | undefined;
  if (!category) {
    throw new ForbiddenException('Danh mục không tồn tại hoặc không khả dụng.');
  }
  // W3-02 rule 5: trường bắt buộc theo danh mục (categories.requirement_fields).
  const check = checkRequirementFields(category.requirement_fields, body.fields);
  if (!check.ok) {
    if (check.kind === 'missing') {
      throw new UnprocessableEntityException(`Thiếu trường bắt buộc: ${check.labels.join(', ')}.`);
    }
    if (check.kind === 'unknown') {
      throw new BadRequestException('Biểu mẫu chứa trường không thuộc danh mục đã chọn.');
    }
    throw new BadRequestException('Giá trị trường biểu mẫu không hợp lệ (cần chuỗi 1–500 ký tự).');
  }
  // W3-02 rule 3: Employee tạo ticket loại 'access' vào hàng chờ phê duyệt.
  const status = initialStatusFor(category.code, roles);
  const created = (await client.query(
    `INSERT INTO public.tickets(category_id, title, description, priority, status, request_fields)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [body.category_id, body.title, body.description, body.priority ?? 'normal',
      status, JSON.stringify(check.values)],
  )).rows[0];
  return (await client.query(`SELECT ${TICKET_SELECT} FROM public.tickets t WHERE t.id=$1`, [created.id])).rows[0];
}

@Controller('api')
@UseGuards(JwtGuard)
export class DeskController {
  constructor(private readonly db: Database) {}
  @Get('me')
  me(@Req() request: AuthRequest) {
    return {
      id: request.claims.sub, username: request.claims.preferred_username ?? '',
      roles: request.claims.realm_access.roles.filter(r => ['Employee', 'Agent', 'Manager', 'Admin'].includes(r)),
      assistant_enabled: assistantEnabled(),
      employee_import_enabled: canImportEmployees(request.claims),
    };
  }
  @Get('categories')
  categories(@Req() request: AuthRequest) {
    return this.db.asUser(request.claims, async client => ({
      data: (await client.query(
        'SELECT id, code, name, description, requirement_fields FROM public.categories WHERE active ORDER BY code',
      )).rows,
    }));
  }
  @Get('tickets')
  tickets(@Req() request: AuthRequest, @Query() query: TicketListQuery) {
    const staff = request.claims.realm_access.roles.some(role => ['Agent', 'Manager'].includes(role));
    if (query.queue && query.queue !== 'my_open' && !staff) {
      throw new ForbiddenException('Hàng chờ này chỉ dành cho kỹ thuật viên và quản lý.');
    }
    if (query.assignee && query.assignee_id || query.queue === 'team_unassigned' && (query.assignee || query.assignee_id)
      || query.queue === 'pending_approval' && query.status && query.status !== 'pending_approval'
      || ['my_open', 'team_unassigned', 'team_assigned'].includes(query.queue ?? '') && ['closed', 'cancelled'].includes(query.status ?? '')) {
      throw new BadRequestException('Tổ hợp bộ lọc hàng chờ không hợp lệ.');
    }
    return this.db.asUser(request.claims, async client => {
      const clauses: string[] = [];
      const values: unknown[] = [];
      const filter = (sql: string, value: unknown) => { values.push(value); clauses.push(`${sql}$${values.length}`); };
      if (query.queue === 'my_open') filter(staff ? 't.assigned_to=' : 't.requester_id=', request.claims.sub);
      if (['my_open', 'team_unassigned', 'team_assigned'].includes(query.queue ?? '')) clauses.push("t.status NOT IN ('closed','cancelled')");
      if (query.queue === 'team_unassigned') clauses.push("t.assigned_to IS NULL AND t.status='assigned' AND private.is_team_member(t.assigned_team_id)");
      if (query.queue === 'team_assigned') clauses.push('t.assigned_to IS NOT NULL AND private.is_team_member(t.assigned_team_id)');
      if (query.queue === 'pending_approval') clauses.push("t.status='pending_approval'");
      if (query.status) filter('t.status=', query.status);
      if (query.team_id) filter('t.assigned_team_id=', query.team_id);
      if (query.assignee_id || query.assignee) filter('t.assigned_to=', query.assignee_id ?? request.claims.sub);
      if (query.priority) filter('t.priority=', query.priority);
      if (query.category_id) filter('t.category_id=', query.category_id);
      if (query.created_from) { values.push(query.created_from); clauses.push(dayFrom('t.created_at', values.length)); }
      if (query.created_to) { values.push(query.created_to); clauses.push(dayTo('t.created_at', values.length)); }
      const term = query.q?.trim();
      if (term) { values.push(likePattern(term)); clauses.push(searchClause(values.length)); }
      if (query.sla === 'breached') clauses.push(SLA_BREACHED);
      if (query.sla === 'at_risk') clauses.push(SLA_AT_RISK);
      const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
      const order = TICKET_ORDER[query.sort === 'sla_due' ? 'sla_due' : 'newest'];
      const total = Number((await client.query(`SELECT count(*) AS total FROM public.tickets t${where}`, values)).rows[0].total);
      const data = (await client.query(`SELECT ${TICKET_SELECT} FROM public.tickets t${where}
        ORDER BY ${order} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.limit, query.offset])).rows;
      return { data, total, limit: query.limit, offset: query.offset, queue: query.queue ?? null };
    });
  }
  @Get('tickets/:id')
  ticket(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.db.asUser(request.claims, async client => {
      const result = await client.query(`SELECT ${TICKET_SELECT} FROM public.tickets t WHERE t.id = $1`, [id]);
      if (!result.rows[0]) throw new NotFoundException('Không tìm thấy yêu cầu.');
      return result.rows[0];
    });
  }
  @Get('tickets/:id/events')
  events(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.db.asUser(request.claims, async client => {
      const ticket = await client.query('SELECT id FROM public.tickets WHERE id = $1', [id]);
      if (!ticket.rowCount) throw new NotFoundException('Không tìm thấy yêu cầu.');
      return { data: (await client.query(
        'SELECT id,ticket_id,actor_id,actor_type,actor_name,event_type,payload,created_at FROM public.ticket_events WHERE ticket_id = $1 ORDER BY created_at, id', [id],
      )).rows };
    });
  }
  @Post('tickets')
  createTicket(@Req() request: AuthRequest, @Body() body: CreateTicket) {
    return this.db.asUser(request.claims, client => createUserTicket(client, request.claims, body));
  }
  /**
   * W3-01: PATCH /api/tickets/:id/status. Một giao dịch qua db.asUser (RLS áp dụng):
   * khóa dòng (FOR UPDATE) → kiểm tra máy trạng thái + vai trò (state-machine.ts) →
   * set_config app.status_note → UPDATE. Trigger DB kiểm tra lại cạnh/vai trò,
   * quản lý waiting_since + sla_paused_ms và ghi ticket_events 'status_changed'
   * {from,to,note} trong cùng giao dịch.
   */
  @Patch('tickets/:id/status')
  updateTicketStatus(
    @Req() request: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTicketStatus,
  ) {
    const roles = activeRoles(request.claims.realm_access.roles);
    return this.db.asUser(request.claims, async client => {
      const ticket = (await client.query(
        'SELECT status, requester_id,ticket_version FROM public.tickets WHERE id = $1 FOR UPDATE', [id],
      )).rows[0] as { status: string; requester_id: string; ticket_version: string } | undefined;
      if (!ticket) throw new NotFoundException('Không tìm thấy yêu cầu.');
      if (body.expected_version !== undefined && Number(ticket.ticket_version) !== body.expected_version) {
        throw new ConflictException('Yêu cầu đã được cập nhật. Vui lòng tải lại trước khi thao tác.');
      }
      const result = validateTransition(ticket.status, body.to, {
        roles,
        isRequester: ticket.requester_id === request.claims.sub,
        resolutionNote: body.resolution_note,
        note: body.note,
      });
      if (!result.ok) throw transitionException(result);
      await client.query("SELECT set_config('app.status_note', $1, true)", [body.note ?? '']);
      const updated = await client.query(
        `UPDATE public.tickets
         SET status = $2, resolution_note = COALESCE($3, resolution_note)
         WHERE id = $1`,
        [id, body.to, body.to === 'resolved' ? body.resolution_note ?? null : null],
      );
      if (!updated.rowCount) {
        throw new ForbiddenException('Bạn không có quyền chuyển trạng thái yêu cầu này.');
      }
      return (await client.query(`SELECT ${TICKET_SELECT} FROM public.tickets t WHERE t.id = $1`, [id])).rows[0];
    });
  }
  /**
   * "Phiếu của tôi": gộp phiếu hỗ trợ và yêu cầu thiết bị mà chính người gọi đã gửi, mới nhất trước.
   * Lọc theo requester ngay trong SQL (Agent/Manager vẫn chỉ thấy đồ của mình ở đây); RLS của hai bảng
   * vẫn áp dụng vì truy vấn chạy qua db.asUser. Chỉ trả trường tóm tắt, chi tiết xem ở trang riêng.
   */
  @Get('my-requests')
  myRequests(@Req() request: AuthRequest, @Query() query: MyRequestsQuery) {
    return this.requestSummaries(request, query, true);
  }
  @Get('requests')
  allRequests(@Req() request: AuthRequest, @Query() query: MyRequestsQuery) {
    if (!request.claims.realm_access.roles.some(role => ['Agent', 'Manager'].includes(role))) {
      throw new ForbiddenException('Chức năng này dành cho kỹ thuật viên và quản lý.');
    }
    return this.requestSummaries(request, query, false);
  }
  private requestSummaries(request: AuthRequest, query: MyRequestsQuery, mine: boolean) {
    return this.db.asUser(request.claims, async client => {
      const items = `(
        SELECT 'ticket'::text AS kind, t.id, t.title, t.status, t.priority, c.name AS category_name,
               NULL::text AS device_type, NULL::text AS device_name, NULL::integer AS quantity, t.created_at, t.updated_at,
               t.category_id
        FROM public.tickets t LEFT JOIN public.categories c ON c.id = t.category_id
        WHERE ($1::uuid IS NULL OR t.requester_id = $1)
        UNION ALL
        SELECT 'device', d.id, NULL, d.status, NULL, NULL, d.device_type, d.device_name, d.quantity, d.created_at, d.updated_at,
               NULL::uuid
        FROM public.device_requests d
        WHERE ($1::uuid IS NULL OR d.requester_id = $1)
      ) r WHERE ($2::text IS NULL OR r.kind = $2)`;
      const values: unknown[] = [mine ? request.claims.sub : null, query.kind ?? null];
      const extra: string[] = [];
      const add = (sql: (p: number) => string, value: unknown) => { values.push(value); extra.push(sql(values.length)); };
      const term = query.q?.trim();
      if (term) add(p => `(r.title ILIKE $${p} ESCAPE '\\' OR r.id::text ILIKE $${p} ESCAPE '\\' OR r.category_name ILIKE $${p} ESCAPE '\\'
        OR r.device_name ILIKE $${p} ESCAPE '\\' OR r.device_type ILIKE $${p} ESCAPE '\\')`, likePattern(term));
      if (query.status) add(p => `r.status = $${p}`, query.status);
      if (query.priority) add(p => `r.priority = $${p}`, query.priority);
      if (query.category_id) add(p => `r.category_id = $${p}`, query.category_id);
      if (query.device_type) add(p => `r.device_type = $${p}`, query.device_type);
      if (query.created_from) add(p => dayFrom('r.created_at', p), query.created_from);
      if (query.created_to) add(p => dayTo('r.created_at', p), query.created_to);
      const filtered = extra.length ? `${items} AND ${extra.join(' AND ')}` : items;
      const total = Number((await client.query(`SELECT count(*) AS total FROM ${filtered}`, values)).rows[0].total);
      const data = (await client.query(
        `SELECT r.* FROM ${filtered} ORDER BY r.created_at DESC, r.id DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, query.limit, query.offset],
      )).rows;
      return { data, total, limit: query.limit, offset: query.offset };
    });
  }
  @Get('device-requests/approvals')
  deviceApprovals(@Req() request: AuthRequest, @Query() query: DeviceListQuery) {
    if (!request.claims.realm_access.roles.includes('Manager')) throw new ForbiddenException('Chỉ quản lý được phê duyệt yêu cầu thiết bị.');
    return this.db.asUser(request.claims, async client => {
      const values: unknown[] = [];
      const clauses = ["d.status='pending'", 'd.department=private.department()', 'd.requester_id<>private.user_id()'];
      const add = (sql: (p: number) => string, value: unknown) => { values.push(value); clauses.push(sql(values.length)); };
      const term = query.q?.trim();
      if (term) add(p => `(d.reason ILIKE $${p} ESCAPE '\\' OR d.device_name ILIKE $${p} ESCAPE '\\' OR d.device_type ILIKE $${p} ESCAPE '\\' OR d.id::text ILIKE $${p} ESCAPE '\\'
        OR EXISTS (SELECT 1 FROM public.device_request_events e WHERE e.request_id=d.id AND e.from_status IS NULL AND e.actor_name ILIKE $${p} ESCAPE '\\'))`, likePattern(term));
      if (query.device_type) add(p => `d.device_type=$${p}`, query.device_type);
      if (query.created_from) add(p => dayFrom('d.created_at', p), query.created_from);
      if (query.created_to) add(p => dayTo('d.created_at', p), query.created_to);
      const where = clauses.join(' AND ');
      const total = Number((await client.query(`SELECT count(*) AS total FROM public.device_requests d WHERE ${where}`, values)).rows[0].total);
      const data = (await client.query(`SELECT d.*, (SELECT nullif(e.actor_name,'') FROM public.device_request_events e
        WHERE e.request_id=d.id AND e.from_status IS NULL ORDER BY e.created_at,e.id LIMIT 1) AS requester_name
        FROM public.device_requests d WHERE ${where} ORDER BY d.created_at,d.id LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.limit, query.offset])).rows;
      return {data,total,limit:query.limit,offset:query.offset};
    });
  }
  @Post('device-requests/:id/decision')
  decideDevice(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: DecideDeviceRequest) {
    if (!request.claims.realm_access.roles.includes('Manager')) throw new ForbiddenException('Chỉ quản lý được phê duyệt yêu cầu thiết bị.');
    return this.db.asUser(request.claims, async client => {
      // authenticated has no direct UPDATE grant; the existing definer RPC owns the row lock.
      const current = (await client.query('SELECT status FROM public.device_requests WHERE id=$1', [id])).rows[0];
      if (!current) throw new NotFoundException('Không tìm thấy yêu cầu thiết bị.');
      if (current.status !== body.expected_status) throw new ConflictException('Yêu cầu vừa được cập nhật. Tải lại danh sách trước khi quyết định.');
      try {
        return (await client.query('SELECT * FROM public.transition_device_request($1,$2,$3)', [id,body.to,body.note ?? null])).rows[0];
      } catch(error) {
        if ((error as {code?:string}).code === '45011') throw new ConflictException('Yêu cầu vừa được cập nhật. Tải lại danh sách trước khi quyết định.');
        throw error;
      }
    });
  }
  @Get('device-requests')
  devices(@Req() request: AuthRequest, @Query() query: DeviceListQuery) {
    return this.db.asUser(request.claims, async client => {
      const values: unknown[] = [];
      const clauses: string[] = [];
      const add = (sql: (p: number) => string, value: unknown) => { values.push(value); clauses.push(sql(values.length)); };
      const term = query.q?.trim();
      if (term) add(p => `(d.reason ILIKE $${p} ESCAPE '\\' OR d.device_name ILIKE $${p} ESCAPE '\\' OR d.device_type ILIKE $${p} ESCAPE '\\' OR d.id::text ILIKE $${p} ESCAPE '\\')`, likePattern(term));
      if (query.status) add(p => `d.status=$${p}`, query.status);
      if (query.device_type) add(p => `d.device_type=$${p}`, query.device_type);
      if (query.department?.trim()) add(p => `d.department ILIKE $${p} ESCAPE '\\'`, likePattern(query.department!.trim()));
      if (query.created_from) add(p => dayFrom('d.created_at', p), query.created_from);
      if (query.created_to) add(p => dayTo('d.created_at', p), query.created_to);
      const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
      const total = Number((await client.query(`SELECT count(*) AS total FROM public.device_requests d${where}`, values)).rows[0].total);
      const data = (await client.query(
        `SELECT d.* FROM public.device_requests d${where} ORDER BY d.created_at DESC, d.id DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, query.limit, query.offset],
      )).rows;
      return { data, total, limit: query.limit, offset: query.offset };
    });
  }
  @Post('device-requests')
  createDevice(@Req() request: AuthRequest, @Body() body: CreateDeviceRequest) {
    return this.db.asUser(request.claims, client=>createUserDeviceRequest(client,body));
  }
}

/**
 * W3-06 (ADR 0007, QĐ-3): luồng tải tệp đính kèm — QUÉT clamd TRƯỚC, chỉ LƯU SeaweedFS
 * khi sạch, rồi INSERT metadata. RLS là nguồn ủy quyền (nhiều bước DB đi qua db.asUser).
 *
 * Ánh xạ HTTP theo ADR:
 *   clean      -> 201, trả bản ghi metadata (scan_status='clean').
 *   infected   -> 422, KHÔNG gọi SeaweedFS, ghi metadata scan_status='infected'.
 *   clamd lỗi/timeout -> 503, ghi metadata scan_status='failed'.
 *
 * Giới hạn dựng TRƯỚC khi chạm clamd: allow-list content-type + trần 10 MiB trên byte
 * đã giải mã. file_name do client gửi chỉ lưu vào cột, không dùng làm đường dẫn/object key.
 */
@Controller('api')
@UseGuards(JwtGuard)
export class AttachmentsController {
  constructor(private readonly db: Database) {}

  private limits() {
    // Env chỉ được PHÉP hạ trần xuống (DB CHECK vẫn chốt 10 MiB); timeout clamd có thể chỉnh.
    const configured = Number(process.env.ATTACHMENT_MAX_BYTES ?? MAX_ATTACHMENT_BYTES);
    const maxBytes = Number.isFinite(configured) && configured > 0
      ? Math.min(configured, MAX_ATTACHMENT_BYTES) : MAX_ATTACHMENT_BYTES;
    const timeoutMs = Number(process.env.CLAMD_TIMEOUT_MS ?? 5000);
    return { maxBytes, timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 5000 };
  }

  @Post('tickets/:id/attachments')
  async uploadAttachment(
    @Req() request: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UploadAttachment,
  ) {
    // (1) Chặn type + kích thước TRƯỚC khi kết nối clamd/lưu object.
    if (!(ALLOWED_CONTENT_TYPES as readonly string[]).includes(body.content_type)) {
      throw new BadRequestException('Loại tệp không được phép tải lên.');
    }
    const bytes = Buffer.from(body.content_base64, 'base64');
    const { maxBytes, timeoutMs } = this.limits();
    if (bytes.length === 0 || bytes.length > maxBytes) {
      throw new UnprocessableEntityException('Tệp đính kèm rỗng hoặc vượt trần 10 MiB.');
    }

    // (2) Cổng nhìn thấy theo RLS — chạy TRƯỚC bước lưu để một ticket không được phép
    //     nhìn thấy không thể để lại object mồ côi trong SeaweedFS.
    await this.db.asUser(request.claims, async client => {
      const visible = await client.query('SELECT status FROM public.tickets WHERE id = $1', [id]);
      if (!visible.rowCount) throw new NotFoundException('Không tìm thấy yêu cầu.');
      if (['closed', 'cancelled'].includes(visible.rows[0].status)) {
        throw new ConflictException('Phiếu đã đóng hoặc đã hủy nên không thêm tệp được.');
      }
    });

    // (3) Quét stream qua clamd INSTREAM (địa chỉ từ compose: CLAMD_ADDR).
    const scan = await scanWithClamd(process.env.CLAMD_ADDR ?? '', bytes, { maxBytes, timeoutMs });
    // Object key do server sinh — không chứa tên tệp của client.
    const objectKey = `attachments/${id}/${randomUUID()}`;

    if (scan.outcome === 'clean') {
      // Commit an intent before any object can exist. DB failure here cannot orphan bytes.
      const pending = await this.db.asUser(request.claims, async client => (await client.query(
        'SELECT * FROM private.begin_attachment($1, $2, $3, $4, $5)',
        [id, body.file_name, objectKey, body.content_type, bytes.length],
      )).rows[0] as { id: string });
      let stored = false;
      try {
        await putObject(objectKey, body.content_type, bytes);
        stored = true;
        return await this.finish(request, pending.id, 'clean');
      } catch (error) {
        let removed = false;
        for (let attempt = 0; attempt < 3; attempt++) {
          try { await deleteObject(objectKey); removed = true; break; }
          catch { /* Durable pending metadata retains the key if the store is down. */ }
        }
        if (!removed) console.error('Attachment cleanup requires reconciliation', { attachment_id: pending.id });
        try { await this.finish(request, pending.id, 'failed'); }
        catch { console.error('Attachment remains pending', { attachment_id: pending.id }); }
        if (!stored) throw new ServiceUnavailableException('Không lưu được tệp đính kèm. Vui lòng thử lại.');
        throw error;
      }
    }

    if (scan.outcome === 'infected') {
      // KHÔNG gọi SeaweedFS; object_key vẫn reserved nhưng không có object thật đứng sau.
      await this.record(request, id, body, objectKey, bytes.length, 'infected');
      throw new UnprocessableEntityException('Tệp đính kèm bị đánh dấu mã độc nên đã bị chặn.');
    }

    // clamd unreachable/timeout/malformed -> fail-closed.
    await this.record(request, id, body, objectKey, bytes.length, 'failed');
    throw new ServiceUnavailableException('Dịch vụ quét virus chưa sẵn sàng. Vui lòng thử lại.');
  }

  private finish(request: AuthRequest, id: string, status: 'clean' | 'failed') {
    return this.db.asUser(request.claims, async client => (await client.query(
      'SELECT * FROM private.finish_attachment($1, $2)', [id, status],
    )).rows[0]);
  }

  /** Ghi metadata qua SECURITY DEFINER private.record_attachment (chống giả mạo scan_status). */
  private record(
    request: AuthRequest, ticketId: string, body: UploadAttachment,
    objectKey: string, sizeBytes: number, scanStatus: 'clean' | 'infected' | 'failed',
  ) {
    return this.db.asUser(request.claims, async client => (await client.query(
      `SELECT * FROM private.record_attachment($1, $2, $3, $4, $5, $6)`,
      [ticketId, body.file_name, objectKey, body.content_type, sizeBytes, scanStatus],
    )).rows[0]);
  }
}
