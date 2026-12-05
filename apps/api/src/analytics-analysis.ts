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
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash } from "node:crypto";

export interface AnalyticsFact {
  id: string;
  label: string;
  value: number | null;
  unit: string;
  meaning: string;
}
export interface AnalyticsSnapshot {
  id: string;
  generated_at: string;
  scope: "system";
  contains_synthetic: boolean;
  comparison: {
    latest_week: string;
    previous_week: string;
    latest_tickets: number;
    previous_tickets: number;
    change: number;
    change_percent: number | null;
  };
  current_week_start: string;
  facts: AnalyticsFact[];
  analysis_available: boolean;
  weekly: {
    week_start: string;
    tickets: number;
    steps: number;
    human_steps: number;
    system_steps: number;
    ai_steps: number;
    manual_percent: number | null;
    self_service: number;
  }[];
}
export interface AnalyticsItem {
  title: string;
  text: string;
  evidence_ids: string[];
}
export interface AnalyticsAnalysis {
  summary: { text: string; evidence_ids: string[] };
  trends: AnalyticsItem[];
  recommendations: (AnalyticsItem & { priority: "high" | "medium" | "low" })[];
}
export interface AnalyticsAnalysisResult {
  snapshot: AnalyticsSnapshot;
  analysis: AnalyticsAnalysis | null;
  generated_at: string;
  status: "complete" | "insufficient_data";
  cached: boolean;
}
const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

export function analyticsAiConfig(env = process.env) {
  const key = env.AI_API_KEY;
  const model = env.ASSISTANT_CHAT_MODEL || "gemini-flash-latest";
  const base = URL.parse(
    env.AI_API_BASE_URL ||
      "https://generativelanguage.googleapis.com/v1beta/openai/",
  );
  if (
    !key ||
    !/^[\w.\/:\-]{1,120}$/.test(model) ||
    !base ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    !(
      base.protocol === "https:" ||
      (base.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))
    )
  )
    return null;
  return {
    key,
    model,
    url: new URL("chat/completions", base.href.replace(/\/+$/, "") + "/").href,
  };
}

/** Values and all arithmetic come from the database. Labels stay local, outside the model prompt. */
export function analyticsSnapshot(raw: any): AnalyticsSnapshot {
  if (
    raw?.version !== 1 ||
    !raw.totals ||
    !raw.comparison ||
    !Array.isArray(raw.weekly)
  )
    throw new Error("Invalid analytics snapshot");
  const facts: AnalyticsFact[] = [];
  const add = (
    id: string,
    label: string,
    value: unknown,
    unit: string,
    meaning = id,
  ) => {
    if (
      value !== null &&
      (typeof value !== "number" ||
        !Number.isFinite(value) ||
        Math.abs(value) > Number.MAX_SAFE_INTEGER)
    )
      throw new Error("Invalid analytics metric");
    facts.push({ id, label, value: value as number | null, unit, meaning });
  };
  const totals = raw.totals;
  add("tickets.total", "Tổng phiếu hỗ trợ", totals.tickets, "phiếu");
  add("tickets.open", "Phiếu đang mở", totals.open_tickets, "phiếu");
  add(
    "tickets.resolved",
    "Phiếu đã giải quyết hoặc đóng",
    totals.resolved_tickets,
    "phiếu",
  );
  add(
    "tickets.breached",
    "Phiếu có vi phạm SLA trong lịch sử",
    totals.breached_tickets,
    "phiếu",
  );
  add(
    "tickets.avg_hours",
    "Giờ xử lý trung bình đến lần giải quyết đầu",
    totals.average_resolution_hours,
    "giờ",
  );
  add(
    "tickets.approval",
    "Phiếu hỗ trợ chờ phê duyệt",
    totals.pending_approval,
    "phiếu",
  );
  add(
    "tickets.unclaimed",
    "Phiếu đã phân loại/phân công chưa có người nhận",
    totals.ready_unclaimed,
    "phiếu",
  );
  add("devices.total", "Tổng yêu cầu thiết bị", totals.devices, "yêu cầu");
  add(
    "devices.pending",
    "Yêu cầu thiết bị chờ phê duyệt",
    totals.pending_devices,
    "yêu cầu",
  );
  add("self_service.total", "Lượt tự phục vụ", totals.self_service, "lượt");
  add(
    "volume.latest",
    "Phiếu tạo trong tuần hoàn chỉnh gần nhất",
    raw.comparison.latest_tickets,
    "phiếu",
  );
  add(
    "volume.previous",
    "Phiếu tạo trong tuần hoàn chỉnh liền trước",
    raw.comparison.previous_tickets,
    "phiếu",
  );
  add(
    "volume.change",
    "Chênh lệch số phiếu giữa hai tuần",
    raw.comparison.change,
    "phiếu",
  );
  add(
    "volume.change_percent",
    "Thay đổi số phiếu giữa hai tuần",
    raw.comparison.change_percent,
    "%",
  );
  const label = (value: unknown) =>
    typeof value === "string"
      ? value.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 120)
      : "Nhóm";
  for (const [index, category] of (raw.categories || [])
    .slice(0, 6)
    .entries()) {
    add(
      `category.${index}.total`,
      `${label(category.category_name)}: tổng phiếu`,
      category.tickets,
      "phiếu",
      "ticket_count_in_category",
    );
  }
  for (const [index, team] of (raw.teams || []).slice(0, 8).entries()) {
    add(
      `team.${index}.open`,
      `${label(team.team_name)}: phiếu đang mở`,
      team.open_tickets,
      "phiếu",
      team.team_id === "unassigned"
        ? "open_ticket_count_without_team"
        : "open_ticket_count_in_team",
    );
    add(
      `team.${index}.unclaimed`,
      `${label(team.team_name)}: phiếu chờ nhận`,
      team.unclaimed_tickets,
      "phiếu",
      team.team_id === "unassigned"
        ? "unclaimed_ticket_count_without_team"
        : "unclaimed_ticket_count_in_team",
    );
  }
  const deviceStates: Record<string, string> = {
    pending: "chờ duyệt",
    approved: "đã duyệt",
    rejected: "từ chối",
    preparing: "đang chuẩn bị",
    handed_over: "đã bàn giao",
  };
  for (const [index, device] of (raw.devices || []).slice(0, 24).entries()) {
    const name = `${label(device.device_type)} (${deviceStates[device.status] || "khác"})`;
    add(
      `device_group.${index}.requests`,
      name + ": số yêu cầu",
      device.requests,
      "yêu cầu",
      "device_request_count_with_status_" + device.status,
    );
    add(
      `device_group.${index}.units`,
      name + ": số thiết bị",
      device.units,
      "thiết bị",
      "device_unit_count_with_status_" + device.status,
    );
  }
  const last = raw.weekly.at(-1);
  if (last) {
    add(
      "automation.manual_percent",
      "Tỷ lệ đổi trạng thái thủ công ở tuần hoàn chỉnh gần nhất",
      last.manual_percent,
      "%",
    );
    add(
      "automation.human_steps",
      "Lượt đổi trạng thái do người ở tuần hoàn chỉnh gần nhất",
      last.human_steps,
      "lượt",
    );
    add(
      "automation.system_steps",
      "Lượt đổi trạng thái do hệ thống ở tuần hoàn chỉnh gần nhất",
      last.system_steps,
      "lượt",
    );
    add(
      "automation.ai_steps",
      "Lượt đổi trạng thái do AI ở tuần hoàn chỉnh gần nhất",
      last.ai_steps,
      "lượt",
    );
  }
  const previous = raw.weekly.at(-2);
  if (previous) {
    add(
      "automation.previous_manual_percent",
      "Tỷ lệ đổi trạng thái thủ công ở tuần liền trước",
      previous.manual_percent,
      "%",
    );
    add(
      "automation.previous_human_steps",
      "Lượt đổi trạng thái do người ở tuần liền trước",
      previous.human_steps,
      "lượt",
    );
    add(
      "automation.previous_system_steps",
      "Lượt đổi trạng thái do hệ thống ở tuần liền trước",
      previous.system_steps,
      "lượt",
    );
    add(
      "automation.previous_ai_steps",
      "Lượt đổi trạng thái do AI ở tuần liền trước",
      previous.ai_steps,
      "lượt",
    );
  }
  if (raw.vpn) {
    for (const [key, title, unit] of [
      ["tickets_before", "Phiếu trước cập nhật", "phiếu"],
      ["tickets_after", "Phiếu sau cập nhật", "phiếu"],
      ["increase_percent", "Mức tăng phiếu", "%"],
      ["hours_before", "Giờ xử lý trước cập nhật", "giờ"],
      ["hours_after", "Giờ xử lý sau cập nhật", "giờ"],
      ["client_4_2_percent", "Tỷ lệ client mới", "%"],
    ])
      add(
        "vpn." + key,
        "Kịch bản VPN giả lập: " + title,
        raw.vpn[key],
        unit,
        "synthetic_vpn_" + key,
      );
  }
  const { generated_at, ...stable } = raw;
  return {
    id: digest(stable),
    generated_at,
    scope: "system",
    contains_synthetic: raw.contains_synthetic === true,
    comparison: raw.comparison,
    current_week_start: raw.current_week_start,
    weekly: raw.weekly,
    facts,
    analysis_available: !!analyticsAiConfig(),
  };
}

const SYSTEM = `Bạn là chuyên viên phân tích vận hành của DX-Desk. Chỉ phân tích dữ liệu tổng hợp được PostgreSQL tính sẵn.
Phạm vi là toàn hệ thống, không suy ra năng lực của một cá nhân, không tự khẳng định nguyên nhân hay kết quả chưa đo.
Totalling/counting/averaging/percentage là việc của SQL; không tính lại hoặc tự tạo chỉ số. Dùng căn cứ theo mã id.
Văn bản nhận xét và tiêu đề chỉ viết tiếng Việt, KHÔNG viết chữ số, phần trăm, URL, Markdown hoặc JSON bên trong câu.
Các con số chính xác được giao diện chèn riêng từ evidence_ids. Mỗi evidence_ids có từ một đến năm mã căn cứ duy nhất, chỉ dùng đúng mã có trong dữ liệu và có giá trị khác null.
Chỉ so sánh xu hướng giữa hai tuần hoàn chỉnh; tuần đang dở không được dùng để kết luận giảm tải.
Nếu số phiếu tuần nền bằng không, không kết luận tỷ lệ tăng trưởng. Các số đếm hàng chờ là ảnh chụp hiện tại, không phải chuỗi xu hướng; không suy ra hàng chờ đang tăng hoặc đang tích lại. Yêu cầu thiết bị là đề nghị cấp/bàn giao, không phải dữ liệu tồn kho.
Giờ xử lý trung bình là toàn bộ phiếu đã giải quyết/đóng tới lần giải quyết đầu; không có chuỗi thời gian thì không kết luận chỉ số này đang tăng/giảm.
Mỗi đoạn chỉ được diễn giải dữ liệu mà evidence_ids của chính đoạn đó chứng minh. Nhận xét thay đổi tự động hóa phải dẫn cả số tuần gần nhất và mã automation.previous tương ứng, tối đa hai cặp chỉ số.
Các mã without_team là phiếu CHƯA PHÂN NHÓM, không được diễn giải thành một nhóm kỹ thuật đang phụ trách.
Phiếu vi phạm SLA là tổng toàn hệ thống trong lịch sử; KHÔNG gán số này cho một nhóm cụ thể hay cho hàng chờ đang mở khi chưa có chỉ số tương ứng.
Không dùng 'phần lớn', 'đa số', 'chiếm ưu thế' cho phân bố nhóm hoặc thiết bị vì chưa có tỷ trọng SQL. Không tự đặt mục tiêu SLA hay ngưỡng đánh giá cao/thấp; không gọi tổng phiếu là cao/thấp khi chưa có chuẩn so sánh. Chỉ gợi ý quản lý kiểm tra.
Automation chỉ đếm status_changed của phiếu hỗ trợ, không tính chat, bình luận, tạo phiếu hoặc duyệt thiết bị.
Các mã vpn là kịch bản giả lập; không diễn giải thành bằng chứng hiệu quả triển khai thực tế hoặc quan hệ nhân quả.
Đề xuất cụ thể để quản lý cân nhắc: nhận/phân công phiếu, rà SLA, hàng chờ duyệt, tri thức tự phục vụ hoặc rà cấu hình tự động hóa. Không tuyên bố đã thực hiện công việc.
Trả đúng JSON: {"summary":{"text":"...","evidence_ids":["..."]},"trends":[{"title":"...","text":"...","evidence_ids":["..."]}],"recommendations":[{"title":"...","text":"...","priority":"high","evidence_ids":["..."]}]}.
Chỉ chọn hai nhận xét trọng tâm và ba đề xuất thiết thực. Tổng quan tối đa hai câu, ngắn hơn hai trăm năm mươi ký tự; mỗi nhận xét hoặc đề xuất chỉ một câu, ngắn hơn một trăm tám mươi ký tự.
Không viết giải thích dài hoặc nhắc lại các định nghĩa đã hiển thị ở giao diện. Priority chỉ được là high, medium hoặc low. Không thêm trường ngoài schema.`;

export function analyticsPrompt(snapshot: AnalyticsSnapshot) {
  return [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: JSON.stringify({
        scope: "system",
        contains_synthetic: snapshot.contains_synthetic,
        comparison: snapshot.comparison,
        current_week_excluded: true,
        current_week_start: snapshot.current_week_start,
        weekly: snapshot.weekly,
        facts: snapshot.facts
          .filter((fact) => fact.value !== null)
          .map(({ id, value, unit, meaning }) => ({
            id,
            value,
            unit,
            meaning,
          })),
      }),
    },
  ];
}
class InvalidAnalysis extends Error {}
export function validateAnalyticsAnalysis(
  content: string,
  snapshot: AnalyticsSnapshot,
): AnalyticsAnalysis {
  if (content.length > 30000) throw new InvalidAnalysis();
  let result: any;
  try {
    const text = content
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    result = JSON.parse(text);
  } catch {
    throw new InvalidAnalysis();
  }
  const keys = (value: any, required: string[]) =>
    value &&
    !Array.isArray(value) &&
    typeof value === "object" &&
    Object.keys(value).sort().join("|") === required.sort().join("|");
  const text = (value: any, max: number) =>
    typeof value === "string" &&
    value.trim().length >= 8 &&
    value.length <= max &&
    !/[\p{N}{}\[\]`<>]|https?:\/\//u.test(value);
  const allowed = new Set(
    snapshot.facts.filter((fact) => fact.value !== null).map((fact) => fact.id),
  );
  const evidence = (value: any) =>
    Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= 8 &&
    new Set(value).size === value.length &&
    value.every((id) => typeof id === "string" && allowed.has(id));
  if (
    !keys(result, ["summary", "trends", "recommendations"]) ||
    !keys(result.summary, ["text", "evidence_ids"]) ||
    !text(result.summary.text, 700) ||
    !evidence(result.summary.evidence_ids)
  )
    throw new InvalidAnalysis();
  for (const [name, recommendation] of [
    ["trends", false],
    ["recommendations", true],
  ] as const) {
    if (
      !Array.isArray(result[name]) ||
      result[name].length < 1 ||
      result[name].length > 4
    )
      throw new InvalidAnalysis();
    for (const item of result[name])
      if (
        !keys(
          item,
          recommendation
            ? ["title", "text", "evidence_ids", "priority"]
            : ["title", "text", "evidence_ids"],
        ) ||
        !text(item.title, 120) ||
        !text(item.text, 600) ||
        !evidence(item.evidence_ids) ||
        (recommendation && !["high", "medium", "low"].includes(item.priority))
      )
        throw new InvalidAnalysis();
  }
  // Complete visible comparisons from authoritative SQL when the model omitted
  // the previous-week citation. Never invent a baseline or accept a null one.
  for (const item of [result.summary, ...result.trends]) {
    if (!/tăng|giảm/iu.test(item.text + (item.title || ""))) continue;
    for (const name of [
      "manual_percent",
      "human_steps",
      "system_steps",
      "ai_steps",
    ]) {
      if (!item.evidence_ids.includes("automation." + name)) continue;
      const previous = "automation.previous_" + name;
      if (!allowed.has(previous)) throw new InvalidAnalysis();
      if (!item.evidence_ids.includes(previous))
        item.evidence_ids.push(previous);
    }
    if (item.evidence_ids.length > 8) throw new InvalidAnalysis();
  }
  return result;
}

async function providerJson(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Empty response");
  let content = "",
    size = 0;
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 128000) {
        await reader.cancel();
        throw new Error("Oversize response");
      }
      content += decoder.decode(part.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(content + decoder.decode());
  } catch {
    throw new InvalidAnalysis();
  }
}

@Injectable()
export class AnalyticsAnalysisService {
  private readonly cache = new Map<
    string,
    { expires: number; result: AnalyticsAnalysisResult }
  >();
  private readonly pending = new Map<
    string,
    Promise<AnalyticsAnalysisResult>
  >();
  private readonly users = new Map<
    string,
    { expires: number; count: number }
  >();
  async analyze(
    snapshot: AnalyticsSnapshot,
    owner: string,
  ): Promise<AnalyticsAnalysisResult> {
    if (
      snapshot.facts.find((fact) => fact.id === "tickets.total")?.value === 0 &&
      snapshot.facts.find((fact) => fact.id === "devices.total")?.value === 0
    ) {
      return {
        snapshot,
        analysis: null,
        status: "insufficient_data",
        generated_at: snapshot.generated_at,
        cached: false,
      };
    }
    const config = analyticsAiConfig();
    if (!config)
      throw new ServiceUnavailableException(
        "Chưa cấu hình kết nối AI cho báo cáo. Kiểm tra cấu hình AI của hệ thống.",
      );
    const key = digest([
        snapshot.id,
        config.url,
        config.model,
        digest(config.key),
      ]),
      now = Date.now();
    for (const [id, value] of this.cache)
      if (value.expires <= now) this.cache.delete(id);
    for (const [id, value] of this.users)
      if (value.expires <= now) this.users.delete(id);
    const cached = this.cache.get(key);
    if (cached) return { ...cached.result, cached: true };
    const active = this.pending.get(key);
    if (active) return active;
    const user = this.users.get(owner) || { expires: now + 60000, count: 0 };
    if (user.count >= 4)
      throw new HttpException(
        "Bạn đã yêu cầu phân tích nhiều lần. Vui lòng chờ một phút rồi thử lại.",
        429,
      );
    if (this.pending.size >= 2)
      throw new ServiceUnavailableException(
        "AI đang xử lý các báo cáo khác. Vui lòng thử lại sau.",
      );
    user.count++;
    this.users.set(owner, user);
    const work = this.generate(snapshot, config);
    this.pending.set(key, work);
    try {
      const result = await work;
      if (this.cache.size >= 16)
        this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(key, { expires: Date.now() + 120000, result });
      return result;
    } finally {
      this.pending.delete(key);
    }
  }
  private async generate(
    snapshot: AnalyticsSnapshot,
    config: NonNullable<ReturnType<typeof analyticsAiConfig>>,
  ): Promise<AnalyticsAnalysisResult> {
    const signal = AbortSignal.timeout(120000);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const messages = analyticsPrompt(snapshot);
        if (attempt)
          messages.push({
            role: "user",
            content:
              "Sửa định dạng: chỉ JSON theo schema. Mỗi evidence_ids từ một đến năm mã duy nhất có giá trị khác null; không có chữ số trong câu. Mọi nhận xét tăng/giảm tự động hóa phải dẫn cả mã tuần hiện tại và automation.previous tương ứng. Chỉ hai nhận xét và ba đề xuất ngắn.",
          });
        const response = await fetch(config.url, {
          method: "POST",
          redirect: "error",
          signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + config.key,
          },
          body: JSON.stringify({
            model: config.model,
            temperature: 0,
            max_tokens: 2400,
            stream: false,
            response_format: { type: "json_object" },
            messages,
          }),
        });
        if (!response.ok) {
          await response.body?.cancel();
          if ([401, 403].includes(response.status))
            throw new ServiceUnavailableException(
              "Gateway AI không xác thực được. Cần kiểm tra hoặc cập nhật khóa AI.",
            );
          throw new ServiceUnavailableException(
            "Gateway AI chưa trả lời được. Vui lòng thử lại sau.",
          );
        }
        const body = await providerJson(response),
          content = body?.choices?.[0]?.message?.content;
        if (typeof content !== "string") throw new InvalidAnalysis();
        const analysis = validateAnalyticsAnalysis(content, snapshot);
        return {
          snapshot,
          analysis,
          status: "complete",
          generated_at: new Date().toISOString(),
          cached: false,
        };
      } catch (error) {
        if (error instanceof InvalidAnalysis && attempt === 0) continue;
        if (error instanceof ServiceUnavailableException) throw error;
        const timedOut =
          error instanceof Error &&
          ["TimeoutError", "AbortError"].includes(error.name);
        console.warn(
          "Operational analysis failed: " +
            (error instanceof InvalidAnalysis
              ? "invalid_output"
              : timedOut
                ? "timeout"
                : "upstream_io"),
        );
        throw new ServiceUnavailableException(
          timedOut
            ? "AI đang phản hồi chậm. Vui lòng thử lại sau."
            : error instanceof InvalidAnalysis
              ? "Nội dung phân tích AI chưa hợp lệ. Vui lòng thử lại."
              : "Chưa nhận được phân tích AI. Vui lòng thử lại sau.",
        );
      }
    }
    throw new ServiceUnavailableException("Chưa nhận được phân tích AI.");
  }
}
