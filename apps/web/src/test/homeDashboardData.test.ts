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

import { beforeEach, expect, it, vi } from "vitest";
import {
  emptyHomeData,
  homeNotices,
  homeSchedule,
  homeTasks,
  loadHomeData,
  monthSummary,
  readHomePages,
} from "../modules/core/homeDashboardData";
import * as api from "../services/api";
import type { MyRequestItem, Ticket } from "../types/api";
const now = new Date("2027-01-01T00:30:00+07:00");
const item = (
  id: string,
  status = "new",
  kind: "ticket" | "device" = "ticket",
  created_at = "2026-12-31T17:05:00Z",
): MyRequestItem => ({
  id,
  kind,
  status,
  created_at,
  updated_at: created_at,
  title: "Phiếu " + id,
  priority: "normal",
  category_name: null,
  device_type: kind === "device" ? "mouse" : null,
  quantity: 1,
});
const ticket = (id: string, extra: Partial<Ticket> = {}): Ticket => ({
  id,
  requester_id: "u",
  category_id: "c",
  title: "Phiếu " + id,
  description: "Nội dung",
  priority: "normal",
  status: "assigned",
  assigned_to: "agent",
  created_at: "2026-12-31T17:00:00Z",
  updated_at: "2026-12-31T17:00:00Z",
  sla_due_at: "2027-01-01T04:00:00Z",
  ...extra,
});
beforeEach(() => vi.restoreAllMocks());
it("uses Vietnam month boundaries across a year change and separates current statuses", () => {
  const value = monthSummary(
    [
      item("open"),
      item("done", "resolved"),
      item("rejected", "rejected", "device"),
      item("old", "closed", "ticket", "2026-12-31T16:59:00Z"),
      item("future", "new", "ticket", "2027-01-02T00:00:00Z"),
    ],
    now,
  );
  expect(value).toEqual({ total: 3, open: 1, done: 1, cancelled: 1 });
});
it("reads every page instead of silently limiting monthly totals to the first page", async () => {
  const all = Array.from({ length: 101 }, (_, i) => item("row-" + i));
  const fetch = vi.fn(async (limit: number, offset: number) => ({
    data: all.slice(offset, offset + limit),
    limit,
    offset,
    total: all.length,
  }));
  expect(await readHomePages(fetch, new AbortController().signal)).toHaveLength(
    101,
  );
  expect(fetch.mock.calls.map((call) => call[1])).toEqual([0, 100]);
});
it("deduplicates moving-page rows and rejects an unbounded result rather than claiming no work", async () => {
  const duplicate = Array.from({ length: 100 }, (_, i) => item("row-" + i));
  const fetch = vi.fn(async (_limit: number, offset: number) => ({
    data: offset ? [duplicate[0], item("last")] : duplicate,
    limit: 100,
    offset,
    total: 102,
  }));
  expect(await readHomePages(fetch, new AbortController().signal)).toHaveLength(
    101,
  );
  await expect(
    readHomePages(
      async () => ({ data: duplicate, limit: 100, offset: 0, total: 5000 }),
      new AbortController().signal,
    ),
  ).rejects.toThrow("loading limit");
});
it("does not start reads for an aborted request", async () => {
  const controller = new AbortController();
  controller.abort();
  const fetch = vi.fn();
  await expect(readHomePages(fetch, controller.signal)).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});
it("keeps failed resources distinct from empty resources and respects module and role gates", async () => {
  const personal = vi
    .spyOn(api, "getMyRequests")
    .mockResolvedValue({ data: [], limit: 100, offset: 0, total: 0 });
  const tickets = vi
    .spyOn(api, "getTickets")
    .mockRejectedValue(new Error("offline"));
  const approvals = vi.spyOn(api, "getDeviceApprovals");
  const devices = vi.spyOn(api, "getDeviceRequests");
  const value = await loadHomeData(
    { desk: true, devices: false, roles: ["Employee"] },
    new AbortController().signal,
  );
  expect(personal).toHaveBeenCalledWith(100, 0, "ticket");
  expect(value.personal.error).toBeUndefined();
  expect(value.assigned.error).toBeTruthy();
  expect(tickets).toHaveBeenCalledTimes(1);
  expect(approvals).not.toHaveBeenCalled();
  expect(devices).not.toHaveBeenCalled();
});
it("builds an agenda from existing effective SLA deadlines and omits paused or finished tickets", () => {
  const data = emptyHomeData();
  data.assigned.data = [
    ticket("soon"),
    ticket("paused", {
      status: "waiting_user",
      waiting_since: "2026-12-31T17:00:00Z",
    }),
    ticket("finished", { status: "resolved" }),
    ticket("overdue", { sla_due_at: "2026-12-31T17:00:00Z" }),
    ticket("far", { sla_due_at: "2027-02-15T00:00:00Z" }),
    ticket("shifted", {
      sla_due_at: "2026-12-31T17:15:00Z",
      sla_paused_ms: 3600000,
    }),
  ];
  data.approvals.data = [ticket("soon")];
  const schedule = homeSchedule(data, now);
  expect(schedule.map((row) => row.ticket.id)).toEqual(["shifted", "soon"]);
  expect(schedule[0].due).toBe(Date.parse("2026-12-31T18:15:00Z"));
});
it("does not infer staff work from personal visibility or label waiting/finished assignments as active work", () => {
  const data = emptyHomeData();
  data.personal.data = [item("reply", "waiting_user")];
  data.assigned.data = [
    ticket("pending"),
    ticket("done", { status: "resolved" }),
    ticket("waiting", { status: "waiting_user" }),
  ];
  data.team.data = [ticket("team")];
  const employee = homeTasks(data, {
    desk: true,
    devices: true,
    roles: ["Employee"],
  });
  expect(employee.map((row) => row.id)).toEqual(["reply"]);
  const manager = homeTasks(data, {
    desk: true,
    devices: false,
    roles: ["Manager"],
  });
  expect(manager.find((row) => row.id === "assigned")?.count).toBe(1);
  expect(manager.find((row) => row.id === "team")?.count).toBe(1);
});
it("creates deduplicated status updates using the real activity dates, not invented announcements", () => {
  const data = emptyHomeData();
  data.assigned.data = [ticket("same")];
  data.personal.data = [item("same", "waiting_user")];
  data.devices.data = [
    {
      id: "device",
      requester_id: "u",
      device_type: "mouse",
      quantity: 1,
      reason: "Cần thiết bị",
      status: "approved",
      created_at: "2026-12-01T00:00:00Z",
      decided_at: "2027-01-01T00:00:00Z",
    },
  ];
  const notices = homeNotices(data, {
    desk: true,
    devices: true,
    roles: ["Agent"],
  });
  expect(notices.filter((row) => row.id === "ticket:same")).toHaveLength(1);
  expect(notices[0].id).toBe("device:device");
  expect(notices[0].at).toBe("2027-01-01T00:00:00Z");
  expect(notices[0].to).toBe("/device-requests");
});
