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
  getDeviceApprovals,
  getDeviceRequests,
  getMyRequests,
  getTickets,
} from "../../services/api";
import type {
  DeviceRequest,
  MyRequestItem,
  PaginatedResponse,
  Ticket,
} from "../../types/api";
import { computeSlaSnapshot } from "../../lib/sla";

export const HOME_TIME_ZONE = "Asia/Ho_Chi_Minh";
const PAGE_SIZE = 100;
const MAX_PAGES = 20;
export interface HomeOptions {
  desk: boolean;
  devices: boolean;
  roles: readonly string[];
}
export interface HomeResource<T> {
  data: T[];
  error?: string;
}
export interface HomeData {
  personal: HomeResource<MyRequestItem>;
  assigned: HomeResource<Ticket>;
  team: HomeResource<Ticket>;
  approvals: HomeResource<Ticket>;
  deviceApprovals: HomeResource<DeviceRequest>;
  devices: HomeResource<DeviceRequest>;
}
export const emptyHomeData = (): HomeData => ({
  personal: { data: [] },
  assigned: { data: [] },
  team: { data: [] },
  approvals: { data: [] },
  deviceApprovals: { data: [] },
  devices: { data: [] },
});

/** Read existing paginated APIs only. Never turn a failed/truncated request into an empty queue. */
export async function readHomePages<T extends { id: string; kind?: string }>(
  page: (limit: number, offset: number) => Promise<PaginatedResponse<T>>,
  signal: AbortSignal,
): Promise<T[]> {
  const rows = new Map<string, T>();
  let offset = 0;
  for (let index = 0; index < MAX_PAGES; index++) {
    signal.throwIfAborted();
    const result = await page(PAGE_SIZE, offset);
    signal.throwIfAborted();
    if (!Array.isArray(result.data)) throw new Error("Invalid list response");
    for (const item of result.data)
      rows.set((item.kind ?? "") + ":" + item.id, item);
    offset += result.data.length;
    if (
      !result.data.length ||
      (typeof result.total === "number"
        ? offset >= result.total
        : result.data.length < PAGE_SIZE)
    )
      return [...rows.values()];
  }
  throw new Error("Dashboard list exceeds its loading limit");
}

export async function loadHomeData(
  options: HomeOptions,
  signal: AbortSignal,
): Promise<HomeData> {
  const staff = options.roles.some(
    (role) => role === "Agent" || role === "Manager",
  );
  const manager = options.roles.includes("Manager");
  const result = emptyHomeData();
  const tasks: Promise<void>[] = [];
  const read = <K extends keyof HomeData>(
    key: K,
    fetch: () => Promise<HomeData[K]["data"]>,
  ) => {
    tasks.push(
      fetch().then(
        (data) => {
          result[key] = { data } as HomeData[K];
        },
        () => {
          result[key] = {
            data: [],
            error: "Không tải được dữ liệu. Vui lòng thử lại.",
          } as HomeData[K];
        },
      ),
    );
  };
  if (options.desk || options.devices)
    read("personal", () =>
      readHomePages(
        (limit, offset) =>
          getMyRequests(
            limit,
            offset,
            !options.devices ? "ticket" : !options.desk ? "device" : undefined,
          ),
        signal,
      ),
    );
  if (options.desk)
    read("assigned", () =>
      readHomePages(
        (limit, offset) =>
          getTickets(limit, offset, { queue: "my_open", sort: "sla_due" }),
        signal,
      ),
    );
  if (options.desk && staff)
    read("team", () =>
      readHomePages(
        (limit, offset) =>
          getTickets(limit, offset, {
            queue: "team_unassigned",
            sort: "sla_due",
          }),
        signal,
      ),
    );
  if (options.desk && manager)
    read("approvals", () =>
      readHomePages(
        (limit, offset) =>
          getTickets(limit, offset, {
            queue: "pending_approval",
            sort: "sla_due",
          }),
        signal,
      ),
    );
  if (options.devices && manager)
    read("deviceApprovals", () => readHomePages(getDeviceApprovals, signal));
  if (options.devices && staff)
    read("devices", () => readHomePages(getDeviceRequests, signal));
  await Promise.all(tasks);
  signal.throwIfAborted();
  return result;
}

export const requestHeading = (item: MyRequestItem): string => {
  if (item.kind === "ticket") return item.title || "Phiếu hỗ trợ";
  const names: Record<string, string> = {
    laptop: "Laptop",
    monitor: "Màn hình",
    keyboard: "Bàn phím",
    mouse: "Chuột",
    other: "Thiết bị khác",
  };
  const label = item.device_type
    ? names[item.device_type] || item.device_type
    : "Thiết bị";
  return (
    (item.device_name ? label + ": " + item.device_name : label) +
    (item.quantity && item.quantity > 1 ? " × " + item.quantity : "")
  );
};
export function requestLink(item: Pick<MyRequestItem, "kind" | "id">): string {
  if (item.kind === "ticket") return "/tickets/" + encodeURIComponent(item.id);
  return "/device-requests";
}

export function monthSummary(items: MyRequestItem[], now: Date) {
  const key = (date: Date) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: HOME_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
    }).format(date);
  const period = key(now);
  const rows = items.filter(
    (item) =>
      Number.isFinite(Date.parse(item.created_at)) &&
      key(new Date(item.created_at)) === period &&
      Date.parse(item.created_at) <= now.getTime(),
  );
  const done = rows.filter((item) =>
    item.kind === "ticket"
      ? ["resolved", "closed"].includes(item.status)
      : item.status === "handed_over",
  ).length;
  const cancelled = rows.filter((item) =>
    ["cancelled", "rejected"].includes(item.status),
  ).length;
  return {
    total: rows.length,
    open: rows.length - done - cancelled,
    done,
    cancelled,
  };
}

export interface HomeTask {
  id: string;
  title: string;
  count: number;
  to: string;
}
export function homeTasks(data: HomeData, options: HomeOptions): HomeTask[] {
  const personalTickets = data.personal.data.filter(
    (item) => item.kind === "ticket",
  );
  const tasks: HomeTask[] = options.desk
    ? [
        {
          id: "reply",
          title: "Phiếu chờ bạn phản hồi",
          count: personalTickets.filter(
            (item) => item.status === "waiting_user",
          ).length,
          to: "/phieu-cua-toi?loai=ticket",
        },
        {
          id: "confirm",
          title: "Phiếu chờ bạn xác nhận kết quả",
          count: personalTickets.filter((item) => item.status === "resolved")
            .length,
          to: "/phieu-cua-toi?loai=ticket",
        },
      ]
    : [];
  if (
    options.desk &&
    options.roles.some((role) => role === "Agent" || role === "Manager")
  )
    tasks.push(
      {
        id: "assigned",
        title: "Phiếu cần tiếp tục xử lý",
        count: data.assigned.data.filter((item) =>
          ["new", "triaged", "assigned", "in_progress"].includes(item.status),
        ).length,
        to: "/work-queue?queue=my_open",
      },
      {
        id: "team",
        title: "Phiếu của nhóm chờ người nhận",
        count: data.team.data.length,
        to: "/work-queue?queue=team_unassigned",
      },
    );
  if (options.desk && options.roles.includes("Manager"))
    tasks.push({
      id: "approval",
      title: "Phiếu hỗ trợ chờ phê duyệt",
      count: data.approvals.data.length,
      to: "/approvals?loai=ticket",
    });
  if (options.devices && options.roles.includes("Manager"))
    tasks.push({
      id: "device-approval",
      title: "Yêu cầu thiết bị chờ phê duyệt",
      count: data.deviceApprovals.data.length,
      to: options.desk ? "/approvals?loai=device" : "/device-requests",
    });
  if (
    options.devices &&
    options.roles.some((role) => role === "Agent" || role === "Manager")
  )
    tasks.push({
      id: "device-prepare",
      title: "Thiết bị cần chuẩn bị, bàn giao",
      count: data.devices.data.filter((item) =>
        ["approved", "preparing"].includes(item.status),
      ).length,
      to: options.desk ? "/tickets?loai=device" : "/device-requests",
    });
  return tasks.filter((task) => task.count > 0);
}

export interface HomeNotice {
  id: string;
  title: string;
  status: string;
  at: string;
  to: string;
  kind: "ticket" | "device";
}
export function homeNotices(
  data: HomeData,
  options: HomeOptions,
): HomeNotice[] {
  const result = new Map<string, HomeNotice>();
  const ticket = (item: Ticket) =>
    result.set("ticket:" + item.id, {
      id: "ticket:" + item.id,
      title: item.title,
      status: item.status,
      at: item.updated_at,
      to: "/tickets/" + encodeURIComponent(item.id),
      kind: "ticket",
    });
  if (options.desk)
    for (const item of [
      ...data.assigned.data,
      ...data.team.data,
      ...data.approvals.data,
    ])
      ticket(item);
  if (options.devices)
    for (const item of [...data.devices.data, ...data.deviceApprovals.data])
      result.set("device:" + item.id, {
        id: "device:" + item.id,
        title: requestHeading({
          kind: "device",
          ...item,
          updated_at: item.created_at,
          title: null,
          priority: null,
          category_name: null,
        }),
        status: item.status,
        at:
          [
            item.handed_over_at,
            item.prepared_at,
            item.decided_at,
            item.created_at,
          ]
            .filter(
              (value): value is string =>
                !!value && Number.isFinite(Date.parse(value)),
            )
            .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ||
          item.created_at,
        to: requestLink({ kind: "device", id: item.id }),
        kind: "device",
      });
  for (const item of data.personal.data)
    result.set(item.kind + ":" + item.id, {
      id: item.kind + ":" + item.id,
      title: requestHeading(item),
      status: item.status,
      at: item.updated_at,
      to: requestLink(item),
      kind: item.kind,
    });
  return [...result.values()]
    .sort(
      (a, b) => Date.parse(b.at) - Date.parse(a.at) || a.id.localeCompare(b.id),
    )
    .slice(0, 5);
}

export function homeSchedule(
  data: HomeData,
  now: Date,
): { ticket: Ticket; due: number }[] {
  const unique = new Map(
    [...data.assigned.data, ...data.approvals.data].map((ticket) => [
      ticket.id,
      ticket,
    ]),
  );
  return [...unique.values()]
    .map((ticket) => ({
      ticket,
      sla: computeSlaSnapshot(ticket, now.getTime()),
    }))
    .filter(
      ({ sla }) =>
        sla.hasSla &&
        !sla.isFinished &&
        !sla.isPaused &&
        sla.effectiveDue >= now.getTime() &&
        sla.effectiveDue <= now.getTime() + 30 * 86400000,
    )
    .map(({ ticket, sla }) => ({ ticket, due: sla.effectiveDue }))
    .sort((a, b) => a.due - b.due || a.ticket.id.localeCompare(b.ticket.id))
    .slice(0, 5);
}
