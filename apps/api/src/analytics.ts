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
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Post,
  Query,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import { IsIn, IsOptional, IsUUID, Matches } from "class-validator";
import { DATE_PATTERN, TICKET_PRIORITY_VALUES, TICKET_STATUS_VALUES } from "./dto";
import { dayFrom, dayTo, SLA_AT_RISK, SLA_BREACHED } from "./ticket-list";

/** Bộ lọc của số liệu tổng hợp trên trang Báo cáo vận hành. */
export class AnalyticsOverviewQuery {
  @IsOptional() @Matches(DATE_PATTERN) created_from?: string;
  @IsOptional() @Matches(DATE_PATTERN) created_to?: string;
  @IsOptional() @IsUUID() category_id?: string;
  @IsOptional() @IsUUID() team_id?: string;
  @IsOptional() @IsIn(TICKET_PRIORITY_VALUES) priority?: string;
  @IsOptional() @IsIn(TICKET_STATUS_VALUES) status?: string;
}
import { SignJWT } from "jose";
import { JwtGuard, type AuthRequest } from "./auth";
import { Database } from "./database";
import {
  AnalyticsAnalysisService,
  analyticsSnapshot,
} from "./analytics-analysis";

@Controller("api/analytics")
@UseGuards(JwtGuard)
export class AnalyticsController {
  constructor(
    private readonly db: Database,
    private readonly analysis: AnalyticsAnalysisService,
  ) {}
  private allowed(request: AuthRequest) {
    if (!request.claims.realm_access.roles.includes("Manager"))
      throw new ForbiddenException("Chỉ quản lý được xem báo cáo.");
    if (
      !(process.env.METABASE_PROFILES ?? "")
        .split(",")
        .some((profile) => profile.trim() === "full")
    )
      throw new ServiceUnavailableException(
        "Phân tích báo cáo cần hồ sơ full.",
      );
  }
  private async snapshot(request: AuthRequest) {
    this.allowed(request);
    return this.db.asUser(request.claims, async (client) =>
      analyticsSnapshot(
        (await client.query("SELECT public.analytics_snapshot() AS snapshot"))
          .rows[0].snapshot,
      ),
    );
  }
  @Get("summary")
  @Header("Cache-Control", "no-store")
  summary(@Req() request: AuthRequest) {
    return this.snapshot(request);
  }
  /**
   * Số liệu tổng hợp theo bộ lọc (ngày tạo, danh mục, nhóm, ưu tiên, trạng thái) cho trang Báo cáo vận hành.
   * Chạy dưới RLS của Quản lý; chỉ trả số đếm, không có định danh cá nhân.
   */
  @Get("overview")
  @Header("Cache-Control", "no-store")
  overview(@Req() request: AuthRequest, @Query() query: AnalyticsOverviewQuery) {
    if (!request.claims.realm_access.roles.includes("Manager"))
      throw new ForbiddenException("Chỉ quản lý được xem báo cáo.");
    return this.db.asUser(request.claims, async (client) => {
      const values: unknown[] = [];
      const clauses: string[] = [];
      const add = (sql: (p: number) => string, value: unknown) => { values.push(value); clauses.push(sql(values.length)); };
      if (query.created_from) add((p) => dayFrom("t.created_at", p), query.created_from);
      if (query.created_to) add((p) => dayTo("t.created_at", p), query.created_to);
      if (query.category_id) add((p) => `t.category_id = $${p}`, query.category_id);
      if (query.team_id) add((p) => `t.assigned_team_id = $${p}`, query.team_id);
      if (query.priority) add((p) => `t.priority = $${p}`, query.priority);
      if (query.status) add((p) => `t.status = $${p}`, query.status);
      const where = clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
      const totals = (await client.query(
        `SELECT count(*)::int AS total,
           count(*) FILTER (WHERE t.status NOT IN ('resolved','closed','cancelled'))::int AS open,
           count(*) FILTER (WHERE t.status IN ('resolved','closed'))::int AS resolved,
           count(*) FILTER (WHERE t.status = 'cancelled')::int AS cancelled,
           count(*) FILTER (WHERE ${SLA_BREACHED})::int AS breached,
           count(*) FILTER (WHERE ${SLA_AT_RISK})::int AS at_risk,
           round(avg(greatest(0, extract(epoch FROM (r.at - t.created_at)) / 3600)) FILTER (WHERE r.at IS NOT NULL)::numeric, 1)::float8 AS avg_resolution_hours
         FROM public.tickets t
         LEFT JOIN LATERAL (SELECT max(e.created_at) AS at FROM public.ticket_events e
           WHERE e.ticket_id = t.id AND e.event_type = 'status_changed' AND e.payload->>'to' = 'resolved') r ON true${where}`, values)).rows[0];
      const group = async (select: string, join = "") =>
        (await client.query(`SELECT ${select} AS key, count(*)::int AS count FROM public.tickets t${join}${where} GROUP BY 1 ORDER BY 2 DESC, 1`, values)).rows;
      const dateOnly: string[] = []; const dateValues: unknown[] = [];
      if (query.created_from) { dateValues.push(query.created_from); dateOnly.push(dayFrom("d.created_at", dateValues.length)); }
      if (query.created_to) { dateValues.push(query.created_to); dateOnly.push(dayTo("d.created_at", dateValues.length)); }
      const devices = (await client.query(
        `SELECT count(*)::int AS total, count(*) FILTER (WHERE d.status = 'pending')::int AS pending,
           count(*) FILTER (WHERE d.status = 'approved')::int AS approved, count(*) FILTER (WHERE d.status = 'rejected')::int AS rejected,
           count(*) FILTER (WHERE d.status IN ('preparing','handed_over'))::int AS fulfilling
         FROM public.device_requests d${dateOnly.length ? ` WHERE ${dateOnly.join(" AND ")}` : ""}`, dateValues)).rows[0];
      return {
        generated_at: new Date().toISOString(),
        filters: query,
        totals,
        devices,
        by_status: await group("t.status"),
        by_priority: await group("t.priority"),
        by_category: await group("coalesce(c.name, 'Không rõ')", " LEFT JOIN public.categories c ON c.id = t.category_id"),
        by_team: await group("coalesce(private.team_name(t.assigned_team_id), 'Chưa có nhóm')"),
      };
    });
  }
  @Post("analysis")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async analyze(@Req() request: AuthRequest) {
    return this.analysis.analyze(
      await this.snapshot(request),
      request.claims.sub,
    );
  }
  @Get("embed")
  @Header("Cache-Control", "no-store")
  async embed(@Req() request: AuthRequest) {
    if (!request.claims.realm_access.roles.includes("Manager")) {
      throw new ForbiddenException("Chỉ quản lý được xem báo cáo.");
    }
    const dashboard = Number(process.env.METABASE_DASHBOARD_ID);
    const secret = process.env.METABASE_EMBED_SECRET ?? "";
    const base = URL.parse(process.env.METABASE_PUBLIC_URL ?? "");
    const loopback =
      base && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
    if (
      !(process.env.METABASE_PROFILES ?? "")
        .split(",")
        .some((profile) => profile.trim() === "full") ||
      !base ||
      (base.protocol !== "https:" &&
        !(base.protocol === "http:" && loopback)) ||
      base.username ||
      base.password ||
      base.search ||
      base.hash ||
      !Number.isSafeInteger(dashboard) ||
      dashboard < 1 ||
      !/^[a-f0-9]{64}$/i.test(secret)
    ) {
      throw new ServiceUnavailableException(
        "Báo cáo Metabase chưa sẵn sàng. Cần chạy hồ sơ full và hoàn tất cài đặt.",
      );
    }
    const token = await new SignJWT({ resource: { dashboard }, params: {} })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode(secret));
    const prefix = base.href.replace(/\/+$/, "");
    return { url: `${prefix}/embed/dashboard/${token}#titled=true` };
  }
}
