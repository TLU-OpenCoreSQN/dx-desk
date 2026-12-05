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
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { PoolClient } from "pg";
import { AuthRequest, JwtGuard, type UserClaims } from "./auth";
import { Database } from "./database";
import { TICKET_SELECT } from "./week4";
import {
  likePattern,
  searchClause,
  SLA_AT_RISK,
  SLA_BREACHED,
  TICKET_ORDER,
} from "./ticket-list";
import { validateTransition, TRANSITIONS, type TicketStatus } from "./state-machine";
import { activeRoles } from "./rules";
import { presentArticles } from "./knowledge";

// All reads run under the caller's existing RLS role. No SQL, table name, URL,
// credentials or identity supplied by a model is ever executed/interpolated.
export const agentReadTools = [
  "agent_reference",
  "list_tickets",
  "get_ticket",
  "list_device_requests",
  "get_device_request",
  "operations_report",
  "search_knowledge",
  "list_agent_tasks",
] as const;
export const agentWriteTools = [
  "claim_ticket",
  "reply_ticket",
  "transition_ticket",
  "assign_ticket",
  "transition_device_request",
] as const;
export const personalReadTools = ['list_tickets','get_ticket','list_device_requests','get_device_request'] as const;
export const personalWriteTools = ['create_ticket','reply_ticket','create_device_request'] as const;
export const isStaff = (claims: UserClaims) =>
  claims.realm_access.roles.some((r) => ["Agent", "Manager"].includes(r));
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statuses = [
  "new",
  "triaged",
  "assigned",
  "in_progress",
  "waiting_user",
  "pending_approval",
  "resolved",
  "closed",
  "cancelled",
];
const readFields: Record<string, Record<string, number>> = {
  agent_reference: {},
  list_tickets: {
    query: 500,
    status: 32,
    priority: 20,
    scope: 20,
    sla: 20,
    category_id: 36,
    team_id: 36,
    assignee_id: 36,
    sort: 12,
    from: 10,
    to: 10,
    offset: 8,
    limit: 3,
  },
  get_ticket: { id: 36, offset: 8, limit: 3 },
  list_device_requests: {
    query: 500,
    status: 32,
    department: 63,
    requester_id: 36,
    device_type: 20,
    from: 10,
    to: 10,
    offset: 8,
    limit: 3,
  },
  get_device_request: { id: 36 },
  operations_report: { from: 10, to: 10 },
  search_knowledge: { query: 500, offset: 8, limit: 3 },
  list_agent_tasks: { query: 500, offset: 8, limit: 3 },
};
const writeFields: Record<string, Record<string, number>> = {
  claim_ticket: { id: 36, expected_version: 18 },
  reply_ticket: { id: 36, expected_version: 18, message: 2000 },
  transition_ticket: {
    id: 36,
    expected_version: 18,
    to: 32,
    note: 2000,
    resolution_note: 2000,
  },
  assign_ticket: { id: 36, expected_version: 18, assignee_id: 36, note: 2000 },
  transition_device_request: {
    id: 36,
    expected_status: 32,
    to: 32,
    note: 2000,
  },
};
function parameters(
  body: unknown,
  spec: Record<string, number>,
  allowMissing = false,
): Record<string, string> {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    (!allowMissing && Object.keys(body).length !== Object.keys(spec).length) ||
    Object.keys(body).some((key) => !Object.hasOwn(spec, key))
  )
    throw new BadRequestException("Tham số công cụ không hợp lệ.");
  const result: Record<string, string> = {};
  for (const [key, max] of Object.entries(spec)) {
    const raw = (body as Record<string, unknown>)[key];
    const value = raw === undefined && allowMissing ? "" : raw;
    if (
      typeof value !== "string" ||
      value.trim().length > max ||
      value.includes("\0")
    )
      throw new BadRequestException("Tham số công cụ không hợp lệ.");
    result[key] = value.trim();
  }
  return result;
}
function requireUuid(value: string) {
  if (!uuid.test(value))
    throw new BadRequestException("Cần mã UUID đầy đủ lấy từ kết quả tra cứu.");
}
function number(value: string, fallback: number, min: number, max: number) {
  if (value === "") return fallback;
  if (
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) < min ||
    Number(value) > max
  )
    throw new BadRequestException("Giới hạn hoặc phiên bản không hợp lệ.");
  return Number(value);
}
function choice(value: string, values: string[]) {
  if (value && !values.includes(value))
    throw new BadRequestException("Bộ lọc hoặc trạng thái không hợp lệ.");
}
function validatePeriod(args: Record<string, string>) {
  for (const key of ["from", "to"])
    if (
      args[key] &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(args[key]) ||
        !Number.isFinite(Date.parse(args[key])) ||
        new Date(args[key]).toISOString().slice(0, 10) !== args[key])
    )
      throw new BadRequestException("Ngày phải theo YYYY-MM-DD.");
  if (args.from && args.to && args.from > args.to)
    throw new BadRequestException("Khoảng ngày không hợp lệ.");
}
export function agentWriteArgs(
  kind: string,
  body: unknown,
  claims: UserClaims,
) {
  if ((!isStaff(claims)&&kind!=='reply_ticket') || !Object.hasOwn(writeFields, kind))
    throw new ForbiddenException(
      "Công cụ chỉ dành cho kỹ thuật viên và quản lý.",
    );
  if (kind === "claim_ticket" && !claims.realm_access.roles.includes("Agent"))
    throw new ForbiddenException("Chỉ kỹ thuật viên được nhận phiếu.");
  if (
    kind === "assign_ticket" &&
    !claims.realm_access.roles.includes("Manager")
  )
    throw new ForbiddenException("Chỉ quản lý được phân công lại phiếu.");
  const args = parameters(body, writeFields[kind]);
  requireUuid(args.id);
  if (kind === "transition_device_request") {
    choice(args.expected_status, ["pending", "approved", "preparing"]);
    choice(args.to, ["approved", "rejected", "preparing", "handed_over"]);
    if (!args.expected_status || !args.to)
      throw new BadRequestException("Thiếu trạng thái đề nghị.");
    const predecessor: Record<string, string> = {
      approved: "pending",
      rejected: "pending",
      preparing: "approved",
      handed_over: "preparing",
    };
    if (predecessor[args.to] !== args.expected_status)
      throw new BadRequestException("Cặp trạng thái đề nghị không hợp lệ.");
  } else number(args.expected_version, 0, 1, Number.MAX_SAFE_INTEGER);
  if (kind !== "transition_device_request" && !args.expected_version)
    throw new BadRequestException("Cần đọc phiên bản phiếu trước khi đề xuất.");
  if (
    (kind === "reply_ticket" && args.message.length < 5) ||
    (kind === "assign_ticket" && args.note.length < 5)
  )
    throw new BadRequestException("Nội dung phải có ít nhất 5 ký tự.");
  if (kind === "assign_ticket") requireUuid(args.assignee_id);
  if (kind === "transition_ticket") {
    choice(args.to, statuses);
    if (!args.to) throw new BadRequestException("Thiếu trạng thái.");
  }
  return args;
}

@Controller("api/assistant-tools")
@UseGuards(JwtGuard)
export class AgentReadController {
  constructor(private readonly db: Database) {}
  @Post("read/:tool")
  @HttpCode(200)
  read(
    @Req() request: AuthRequest,
    @Param("tool") tool: string,
    @Body() body: unknown,
  ) {
    if (!isStaff(request.claims)&&!(personalReadTools as readonly string[]).includes(tool))
      throw new ForbiddenException(
        "Công cụ chỉ dành cho kỹ thuật viên và quản lý.",
      );
    if (!Object.hasOwn(readFields, tool))
      throw new BadRequestException("Công cụ không hợp lệ.");
    const args = parameters(body, readFields[tool], true);
    return this.db.asUser(request.claims, async (client) =>
      ({timezone:"Asia/Ho_Chi_Minh",...presentAgentData(await readAgentData(client, tool, args, request.claims)) as Record<string,unknown>}),
    );
  }
}

// PostgreSQL timestamps are Date objects. Preserve the instant, but include the
// UI's offset so the model cannot mistake UTC for Vietnamese local time. JSON
// fields and user-provided strings must remain byte-for-byte unchanged.
export function presentAgentData(value: unknown): unknown {
  if (value instanceof Date) return new Date(value.getTime()+7*60*60*1000).toISOString().replace(/Z$/,"+07:00");
  if (Array.isArray(value)) return value.map(presentAgentData);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,presentAgentData(item)]));
  return value;
}

export async function readAgentData(
  client: PoolClient,
  tool: string,
  args: Record<string, string>,
  claims: UserClaims,
): Promise<unknown> {
  if (tool === "search_knowledge" || tool === "list_agent_tasks") {
    const offset = number(args.offset, 0, 0, 100000),
      limit = number(args.limit, 20, 1, 50),
      term = likePattern(args.query);
    if (tool === "search_knowledge") {
      const where =
        "active AND (title ILIKE $1 ESCAPE '\\' OR summary ILIKE $1 ESCAPE '\\')";
      const total = Number(
        (
          await client.query(
            `SELECT count(*) AS total FROM public.knowledge_articles WHERE ${where}`,
            [term],
          )
        ).rows[0].total,
      );
      const rows = (
        await client.query(
          `SELECT id,slug,title,summary,wiki_path FROM public.knowledge_articles WHERE ${where} ORDER BY slug,id LIMIT $2 OFFSET $3`,
          [term, limit, offset],
        )
      ).rows;
      return {
        data: presentArticles(rows),
        total,
        limit,
        offset,
        next_offset: offset + rows.length < total ? offset + rows.length : null,
        note: "Đây là mục lục và tóm tắt; không phải toàn văn Wiki.",
      };
    }
    const where =
      "kind='create_task' AND (args->>'title' ILIKE $1 ESCAPE '\\' OR args->>'description' ILIKE $1 ESCAPE '\\')";
    const total = Number(
      (
        await client.query(
          `SELECT count(*) AS total FROM private.assistant_actions WHERE ${where}`,
          [term],
        )
      ).rows[0].total,
    );
    const data = (
      await client.query(
        `SELECT id,args,actor_type,created_at FROM private.assistant_actions WHERE ${where} ORDER BY created_at DESC,id DESC LIMIT $2 OFFSET $3`,
        [term, limit, offset],
      )
    ).rows;
    return {
      data,
      total,
      limit,
      offset,
      next_offset: offset + data.length < total ? offset + data.length : null,
      scope:
        "Công việc do tài khoản hiện tại tạo; không đọc hội thoại/công việc riêng của người khác.",
    };
  }
  if (tool === "agent_reference")
    return {
      roles: claims.realm_access.roles.filter((r) =>
        ["Agent", "Manager"].includes(r),
      ),
      department:
        typeof claims.department === "string" ? claims.department : null,
      categories: (
        await client.query(
          "SELECT id,code,name,description,requirement_fields,active FROM public.categories ORDER BY code",
        )
      ).rows,
      teams: (await client.query("SELECT private.staff_teams() AS data"))
        .rows[0].data,
      sla_policies: (
        await client.query(
          "SELECT * FROM public.sla_policies ORDER BY priority",
        )
      ).rows,
      ticket_states: statuses,
      device_types: ["laptop", "monitor", "keyboard", "mouse", "other"],
      instructions:
        "Dữ liệu theo quyền tài khoản hiện tại. Manager không phải quản trị hạ tầng. Không có quyền đọc bí mật, mật khẩu hay hội thoại của người khác.",
    };
  if (tool === "operations_report") {
    validatePeriod(args);
    const values = [args.from || null, args.to || null];
    const period =
      "($1::date IS NULL OR created_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')) AND ($2::date IS NULL OR created_at < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))";
    return {
      period: {
        from: args.from || null,
        to: args.to || null,
        timezone: "Asia/Ho_Chi_Minh",
      },
      scope: "Dữ liệu được phép đọc, không suy diễn dữ liệu bị ẩn.",
      ticket_summary: (
        await client.query(
          `SELECT count(*)::int AS total,count(*) FILTER(WHERE status NOT IN ('closed','cancelled','resolved'))::int AS open,
        count(*) FILTER(WHERE ${SLA_BREACHED})::int AS sla_breached,count(*) FILTER(WHERE ${SLA_AT_RISK})::int AS sla_at_risk FROM public.tickets t WHERE ${period}`,
          values,
        )
      ).rows[0],
      tickets_by_status: (
        await client.query(
          `SELECT status,count(*)::int AS count FROM public.tickets WHERE ${period} GROUP BY status ORDER BY status`,
          values,
        )
      ).rows,
      tickets_by_category: (
        await client.query(
          `SELECT category_id,count(*)::int AS count FROM public.tickets WHERE ${period} GROUP BY category_id ORDER BY count DESC,category_id`,
          values,
        )
      ).rows,
      tickets_by_assignee: (
        await client.query(
          `SELECT assigned_to,private.assignee_name(assigned_to) AS assignee_name,count(*)::int AS count FROM public.tickets WHERE ${period} GROUP BY assigned_to ORDER BY count DESC,assigned_to`,
          values,
        )
      ).rows,
      tickets_by_priority: (
        await client.query(
          `SELECT priority,count(*)::int AS count FROM public.tickets WHERE ${period} GROUP BY priority ORDER BY priority`,
          values,
        )
      ).rows,
      tickets_by_week: (
        await client.query(
          `SELECT date_trunc('week',created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS week,count(*)::int AS count FROM public.tickets WHERE ${period} GROUP BY 1 ORDER BY 1`,
          values,
        )
      ).rows,
      processing_steps_by_actor: (
        await client.query(
          `SELECT actor_type,count(*)::int AS steps FROM public.ticket_events WHERE event_type='status_changed' AND ${period} GROUP BY actor_type ORDER BY actor_type`,
          values,
        )
      ).rows,
      self_service_by_category: (
        await client.query(
          `SELECT category_id,count(*)::int AS count FROM public.self_service_resolutions WHERE ${period} GROUP BY category_id ORDER BY count DESC,category_id`,
          values,
        )
      ).rows,
      devices_by_status: (
        await client.query(
          `SELECT status,count(*)::int AS count FROM public.device_requests WHERE ${period} GROUP BY status ORDER BY status`,
          values,
        )
      ).rows,
      as_of: new Date(),
    };
  }
  if (tool === "get_ticket") {
    requireUuid(args.id);
    const offset = number(args.offset, 0, 0, 100000),
      limit = number(args.limit, 25, 1, 50);
    const ticket = (
      await client.query(
        `SELECT ${TICKET_SELECT} FROM public.tickets t WHERE t.id=$1`,
        [args.id],
      )
    ).rows[0];
    if (!ticket)
      throw new NotFoundException("Không tìm thấy phiếu trong phạm vi quyền.");
    const events = (
      await client.query(
        "SELECT * FROM public.ticket_events WHERE ticket_id=$1 ORDER BY created_at,id LIMIT $2 OFFSET $3",
        [args.id, limit + 1, offset],
      )
    ).rows;
    const attachments = (
      await client.query(
        "SELECT id,file_name,content_type,size_bytes,scan_status,created_at FROM public.attachments WHERE ticket_id=$1 ORDER BY created_at,id",
        [args.id],
      )
    ).rows;
    return {
      ticket,
      allowed_transitions: (TRANSITIONS[ticket.status as TicketStatus] ?? []).filter(to=>validateTransition(ticket.status,to,{
        roles: activeRoles(claims.realm_access.roles),isRequester:ticket.requester_id===claims.sub,
        note:'Nội dung được người dùng cung cấp.',resolutionNote:'Kết quả được người dùng xác nhận.',
      }).ok),
      events: events.slice(0, limit),
      has_more: events.length > limit,
      next_offset: events.length > limit ? offset + limit : null,
      attachments,
      attachment_note:
        "Chỉ trả metadata tệp; không khẳng định đã đọc nội dung nhị phân. Mở trang phiếu để tải theo quyền.",
      url: "/tickets/" + args.id,
    };
  }
  if (tool === "get_device_request") {
    requireUuid(args.id);
    const request = (
      await client.query("SELECT * FROM public.device_requests WHERE id=$1", [
        args.id,
      ])
    ).rows[0];
    if (!request)
      throw new NotFoundException(
        "Không tìm thấy đề nghị trong phạm vi quyền.",
      );
    return {
      request,
      allowed_transitions: request.status==='pending' && claims.realm_access.roles.includes('Manager') && request.requester_id!==claims.sub && request.department===claims.department
        ? ['approved','rejected'] : claims.realm_access.roles.includes('Agent')
          ? request.status==='approved' ? ['preparing'] : request.status==='preparing' ? ['handed_over'] : [] : [],
      events: (
        await client.query(
          "SELECT * FROM public.device_request_events WHERE request_id=$1 ORDER BY created_at,id",
          [args.id],
        )
      ).rows,
      url: "/device-requests",
    };
  }
  const offset = number(args.offset, 0, 0, 100000),
    limit = number(args.limit, 20, 1, 50);
  const values: unknown[] = [];
  const clauses: string[] = [];
  const filter = (sql: string, value: unknown) => {
    values.push(value);
    clauses.push(sql.replace("?", `$${values.length}`));
  };
  validatePeriod(args);
  if (args.from)
    filter(
      "t.created_at >= (?::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')",
      args.from,
    );
  if (args.to)
    filter(
      "t.created_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')",
      args.to,
    );
  if (tool === "list_tickets") {
    choice(args.status, statuses);
    choice(args.priority, ["low", "normal", "high", "critical"]);
    choice(args.scope, isStaff(claims)?["all", "mine", "mine_open", "team_unassigned"]:["all","mine","mine_open"]);
    choice(args.sla, ["breached", "at_risk"]);
    choice(args.sort, ["newest", "sla_due"]);
    for (const key of ["category_id", "team_id", "assignee_id"])
      if (args[key]) requireUuid(args[key]);
    if (args.category_id) filter("t.category_id=?", args.category_id);
    if (args.team_id) filter("t.assigned_team_id=?", args.team_id);
    if (args.assignee_id) filter("t.assigned_to=?", args.assignee_id);
    if (args.query) {
      values.push(likePattern(args.query));
      clauses.push(
        `(${searchClause(values.length)} OR EXISTS(SELECT 1 FROM public.ticket_events e WHERE e.ticket_id=t.id AND e.payload->>'note' ILIKE $${values.length} ESCAPE '\\'))`,
      );
    }
    if (args.status) filter("t.status=?", args.status);
    if (args.priority) filter("t.priority=?", args.priority);
    if (["mine", "mine_open"].includes(args.scope)) filter(isStaff(claims)?"t.assigned_to=?":"t.requester_id=?", claims.sub);
    if (args.scope === "mine_open") clauses.push("t.status NOT IN ('closed','cancelled')");
    if (args.scope === "team_unassigned")
      clauses.push(
        "t.assigned_to IS NULL AND t.status='assigned' AND private.is_team_member(t.assigned_team_id)",
      );
    if (args.sla)
      clauses.push(args.sla === "breached" ? SLA_BREACHED : SLA_AT_RISK);
  } else {
    if (args.requester_id) {
      requireUuid(args.requester_id);
      filter("t.requester_id=?", args.requester_id);
    }
    if (args.department) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(args.department))
        throw new BadRequestException("Mã đơn vị không hợp lệ.");
      filter("t.department=?", args.department);
    }
    if (args.device_type) {
      choice(args.device_type, [
        "laptop",
        "monitor",
        "keyboard",
        "mouse",
        "other",
      ]);
      filter("t.device_type=?", args.device_type);
    }
    choice(args.status, [
      "pending",
      "approved",
      "rejected",
      "preparing",
      "handed_over",
    ]);
    if (args.query) {
      values.push(likePattern(args.query));
      clauses.push(
        `(t.reason ILIKE $${values.length} ESCAPE '\\' OR t.device_type ILIKE $${values.length} ESCAPE '\\' OR t.device_name ILIKE $${values.length} ESCAPE '\\' OR t.id::text ILIKE $${values.length} ESCAPE '\\')`,
      );
    }
    if (args.status) filter("t.status=?", args.status);
  }
  const table =
    tool === "list_tickets" ? "public.tickets" : "public.device_requests";
  const where = clauses.length ? " WHERE " + clauses.join(" AND ") : "";
  const total = Number(
    (
      await client.query(
        `SELECT count(*) AS total FROM ${table} t${where}`,
        values,
      )
    ).rows[0].total,
  );
  const projection =
    tool === "list_tickets"
      ? `t.id,t.title,t.status,t.priority,t.category_id,t.assigned_to,t.assigned_team_id,
    t.ticket_version::float8 AS ticket_version,t.sla_due_at,t.sla_breached,t.created_at,
    private.assignee_name(t.assigned_to) AS assignee_name,private.team_name(t.assigned_team_id) AS team_name`
      : "t.*";
  const order =
    tool === "list_tickets"
      ? TICKET_ORDER[args.sort === "newest" ? "newest" : "sla_due"]
      : "t.created_at DESC,t.id DESC";
  const data = (
    await client.query(
      `SELECT ${projection} FROM ${table} t${where} ORDER BY ${order} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, limit, offset],
    )
  ).rows;
  return {
    data,
    total,
    limit,
    offset,
    next_offset: offset + data.length < total ? offset + data.length : null,
    scope:
      "Theo RLS của tài khoản hiện tại; đây là một trang, không phải toàn bộ dữ liệu.",
  };
}

export async function performAgentWrite(
  client: PoolClient,
  claims: UserClaims,
  kind: string,
  args: Record<string, string>,
) {
  await client.query("SELECT set_config('app.assistant_action',$1,true)", [
    kind,
  ]);
  if (kind === "transition_device_request") {
    // authenticated deliberately has no direct UPDATE grant on this table.
    // The existing RPC acquires the row lock and revalidates the edge. Every
    // target has one predecessor in this acyclic workflow (validated above).
    const current = (
      await client.query(
        "SELECT status FROM public.device_requests WHERE id=$1",
        [args.id],
      )
    ).rows[0];
    if (!current)
      throw new NotFoundException(
        "Không tìm thấy đề nghị trong phạm vi quyền.",
      );
    if (current.status !== args.expected_status)
      throw new ConflictException(
        "Đề nghị đã thay đổi. Hãy đọc lại và xác nhận đề xuất mới.",
      );
    const record = (
      await client.query(
        "SELECT * FROM public.transition_device_request($1,$2,$3)",
        [args.id, args.to, args.note || null],
      )
    ).rows[0];
    return {
      ticket_id: null,
      resource_id: args.id,
      resource_type: "device_request",
      action: kind,
      record,
    };
  }
  const ticket = (
    await client.query(
      `SELECT ${TICKET_SELECT} FROM public.tickets t WHERE t.id=$1 FOR UPDATE OF t`,
      [args.id],
    )
  ).rows[0];
  if (!ticket)
    throw new NotFoundException("Không tìm thấy phiếu trong phạm vi quyền.");
  if (Number(ticket.ticket_version) !== Number(args.expected_version))
    throw new ConflictException(
      "Phiếu đã thay đổi. Hãy đọc lại và xác nhận đề xuất mới.",
    );
  if (kind === "claim_ticket")
    await client.query("SELECT private.claim_ticket($1)", [args.id]);
  else if (kind === "reply_ticket")
    await client.query("SELECT private.add_ticket_comment($1,$2)", [
      args.id,
      args.message,
    ]);
  else if (kind === "assign_ticket")
    await client.query("SELECT private.assign_ticket($1,$2,$3)", [
      args.id,
      args.assignee_id,
      args.note,
    ]);
  else {
    const result = validateTransition(ticket.status, args.to, {
      roles: activeRoles(claims.realm_access.roles),
      isRequester: ticket.requester_id === claims.sub,
      note: args.note,
      resolutionNote: args.resolution_note,
    });
    if (!result.ok) {
      if (result.status === 403) throw new ForbiddenException(result.message);
      throw new BadRequestException(result.message);
    }
    await client.query("SELECT set_config('app.status_note',$1,true)", [
      args.note,
    ]);
    await client.query(
      "UPDATE public.tickets SET status=$2,resolution_note=CASE WHEN $2='resolved' THEN $3 ELSE resolution_note END WHERE id=$1",
      [args.id, args.to, args.resolution_note || null],
    );
  }
  const record = (
    await client.query(
      `SELECT ${TICKET_SELECT} FROM public.tickets t WHERE t.id=$1`,
      [args.id],
    )
  ).rows[0];
  return {
    ticket_id: args.id,
    resource_id: args.id,
    resource_type: "ticket",
    action: kind,
    record,
  };
}
