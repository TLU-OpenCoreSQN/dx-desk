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
  Req,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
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
