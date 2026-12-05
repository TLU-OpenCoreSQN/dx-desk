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
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HomePage } from "../modules/core/pages/HomePage";
import { ModuleProvider } from "../modules/ModuleContext";
import * as api from "../services/api";
import * as auth from "../contexts/AuthContext";
import type {
  DeviceRequest,
  MyRequestItem,
  Ticket,
  UserRole,
} from "../types/api";
import type { ModuleId } from "../modules/types";

let viewer: ReturnType<typeof auth.useAuth>;
let personal: MyRequestItem[],
  assigned: Ticket[],
  team: Ticket[],
  approvals: Ticket[],
  devices: DeviceRequest[],
  deviceApprovals: DeviceRequest[];
const response = <T,>(data: T[], limit = 100, offset = 0) => ({
  data: data.slice(offset, offset + limit),
  limit,
  offset,
  total: data.length,
});
const ticket = (
  id: string,
  status = "assigned",
  extra: Partial<Ticket> = {},
): Ticket => ({
  id,
  requester_id: "employee",
  category_id: "c",
  title: "Phiếu " + id,
  description: "Chi tiết",
  priority: "normal",
  status,
  assigned_to: "user-a",
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  ...extra,
});
const request = (
  id: string,
  status = "new",
  kind: "ticket" | "device" = "ticket",
): MyRequestItem => ({
  id,
  kind,
  status,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  title: kind === "ticket" ? "Yêu cầu " + id : null,
  priority: "normal",
  category_name: null,
  device_type: kind === "device" ? "mouse" : null,
  quantity: 1,
});
function account(roles: UserRole[] = ["Employee"], id = "user-a") {
  return {
    isAuthenticated: true,
    isLoading: false,
    isKeycloakOffline: false,
    token: "test-token",
    profile: { id, username: id, roles, assistant_enabled: true },
    username: id,
    roles,
    hasRole: (role: UserRole) => roles.includes(role),
    login: vi.fn(),
    logout: vi.fn(),
    refreshToken: vi.fn(),
  };
}
function open(enabled: Set<ModuleId> | null = null) {
  return render(
    <MemoryRouter>
      <ModuleProvider enabled={enabled}>
        <HomePage />
      </ModuleProvider>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  vi.restoreAllMocks();
  viewer = account();
  personal = [];
  assigned = [];
  team = [];
  approvals = [];
  devices = [];
  deviceApprovals = [];
  vi.spyOn(auth, "useAuth").mockImplementation(() => viewer);
  vi.spyOn(api, "getMyRequests").mockImplementation(async (limit, offset) =>
    response(personal, limit, offset),
  );
  vi.spyOn(api, "getTickets").mockImplementation(
    async (limit, offset, filters) =>
      response(
        filters?.queue === "team_unassigned"
          ? team
          : filters?.queue === "pending_approval"
            ? approvals
            : assigned,
        limit,
        offset,
      ),
  );
  vi.spyOn(api, "getDeviceRequests").mockImplementation(async (limit, offset) =>
    response(devices, limit, offset),
  );
  vi.spyOn(api, "getDeviceApprovals").mockImplementation(
    async (limit, offset) => response(deviceApprovals, limit, offset),
  );
});
it("keeps the signed-out introduction and does not load private records", () => {
  viewer = {
    ...viewer,
    isAuthenticated: false,
    profile: null,
    username: null,
    roles: [],
  };
  open();
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    "Hệ thống hỗ trợ IT nội bộ",
  );
  expect(
    screen.getByRole("button", { name: "Đăng nhập hệ thống (SSO)" }),
  ).toBeEnabled();
  expect(api.getMyRequests).not.toHaveBeenCalled();
  expect(api.getTickets).not.toHaveBeenCalled();
});
it("keeps the offline sign-in state disabled", () => {
  viewer = {
    ...viewer,
    isAuthenticated: false,
    isKeycloakOffline: true,
    profile: null,
  };
  open();
  expect(
    screen.getByText("Dịch vụ đăng nhập đang tạm thời gián đoạn."),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Đăng nhập hệ thống (SSO)" }),
  ).toBeDisabled();
});
it("shows the reference sections and honest empty states for an Employee", async () => {
  open();
  await screen.findByText("Không có công việc cần xử lý.");
  for (const name of [
    "Việc cần xử lý",
    "Phiếu của tôi",
    "Thông báo",
    "Lịch trình sắp tới",
  ])
    expect(
      screen.getByRole("heading", { name }),
    ).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { name: /Việc trong tháng/ }),
  ).toBeInTheDocument();
  expect(screen.getByText("Bạn chưa gửi phiếu nào.")).toBeInTheDocument();
  expect(screen.getByText("Chưa có thông báo.")).toBeInTheDocument();
  expect(screen.getByText("Không có lịch trình sắp tới.")).toBeInTheDocument();
  expect(api.getTickets).toHaveBeenCalledWith(100, 0, {
    queue: "my_open",
    sort: "sla_due",
  });
  expect(api.getDeviceRequests).not.toHaveBeenCalled();
  expect(api.getDeviceApprovals).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("link", { name: /Phê duyệt phiếu/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: /Bảng việc kỹ thuật viên/ }),
  ).not.toBeInTheDocument();
});
it("shows personal replies/confirmation and real upcoming deadlines to Employee", async () => {
  personal = [request("reply", "waiting_user"), request("result", "resolved")];
  assigned = [
    ticket("due", "in_progress", {
      sla_due_at: new Date(Date.now() + 3600000).toISOString(),
    }),
  ];
  open();
  expect(
    await screen.findByRole("link", { name: /Phiếu chờ bạn phản hồi/ }),
  ).toHaveAttribute("href", "/phieu-cua-toi?loai=ticket");
  expect(
    screen.getByRole("link", { name: /Phiếu chờ bạn xác nhận kết quả/ }),
  ).toBeInTheDocument();
  expect(
    within(
      screen.getByRole("region", { name: "Lịch trình sắp tới" }),
    ).getByRole("link", { name: "Phiếu due" }),
  ).toHaveAttribute("href", "/tickets/due");
  expect(
    within(
      screen.getByRole("table", { name: "Phiếu gần đây của tôi" }),
    ).getByRole("link", { name: "Yêu cầu reply" }),
  ).toHaveAttribute("href", "/tickets/reply");
});
it("shows only the Agent queues and preparation work for Agent", async () => {
  viewer = account(["Agent"]);
  assigned = [ticket("assigned")];
  team = [ticket("team")];
  devices = [
    {
      id: "d",
      requester_id: "another",
      device_type: "laptop",
      quantity: 1,
      reason: "Cấp thiết bị",
      status: "approved",
      created_at: new Date().toISOString(),
    },
  ];
  open();
  expect(
    await screen.findByRole("link", { name: /Phiếu cần tiếp tục xử lý/ }),
  ).toHaveAttribute("href", "/work-queue?queue=my_open");
  expect(
    screen.getByRole("link", { name: /Phiếu của nhóm chờ người nhận/ }),
  ).toHaveAttribute("href", "/work-queue?queue=team_unassigned");
  expect(
    screen.getByRole("link", { name: /Thiết bị cần chuẩn bị, bàn giao/ }),
  ).toHaveAttribute("href", "/tickets?loai=device");
  expect(api.getDeviceApprovals).not.toHaveBeenCalled();
  expect(api.getTickets).not.toHaveBeenCalledWith(
    100,
    0,
    expect.objectContaining({ queue: "pending_approval" }),
  );
});
it("uses the existing department-filtered approval API for Manager and hides disabled devices", async () => {
  viewer = account(["Manager"]);
  approvals = [ticket("approve", "pending_approval")];
  deviceApprovals = [
    {
      id: "d",
      requester_id: "another",
      device_type: "monitor",
      quantity: 1,
      reason: "Cấp thiết bị",
      status: "pending",
      created_at: new Date().toISOString(),
    },
  ];
  const view = open();
  expect(
    await screen.findByRole("link", { name: /Phiếu hỗ trợ chờ phê duyệt/ }),
  ).toHaveAttribute("href", "/approvals?loai=ticket");
  expect(
    screen.getByRole("link", { name: /Yêu cầu thiết bị chờ phê duyệt/ }),
  ).toHaveAttribute("href", "/approvals?loai=device");
  expect(api.getDeviceApprovals).toHaveBeenCalledWith(100, 0);
  view.unmount();
  vi.mocked(api.getDeviceApprovals).mockClear();
  open(new Set(["desk"]));
  await screen.findByRole("link", { name: /Phiếu hỗ trợ chờ phê duyệt/ });
  expect(api.getDeviceApprovals).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("link", { name: /Yêu cầu thiết bị chờ phê duyệt/ }),
  ).not.toBeInTheDocument();
});
it("distinguishes a data error from an empty queue while keeping personal sections usable", async () => {
  viewer = account(["Manager"]);
  vi.mocked(api.getDeviceApprovals).mockRejectedValue(new Error("offline"));
  open();
  await screen.findByText("Chưa tải được đầy đủ dữ liệu.");
  expect(
    screen.queryByText("Không có công việc cần xử lý."),
  ).not.toBeInTheDocument();
  expect(screen.getByText("Bạn chưa gửi phiếu nào.")).toBeInTheDocument();
  vi.mocked(api.getDeviceApprovals).mockResolvedValue(response([]));
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  await screen.findByText("Không có công việc cần xử lý.");
});
it("does not issue writes from the dashboard and refreshes existing reads", async () => {
  const writes = [
    vi.spyOn(api, "claimTicket"),
    vi.spyOn(api, "createTicket"),
    vi.spyOn(api, "createDeviceRequest"),
    vi.spyOn(api, "decideDeviceRequest"),
    vi.spyOn(api, "updateTicketStatus"),
  ];
  open();
  await screen.findByText("Không có công việc cần xử lý.");
  fireEvent.click(screen.getByRole("button", { name: "Làm mới trang chủ" }));
  await waitFor(() => expect(api.getMyRequests).toHaveBeenCalledTimes(2));
  for (const write of writes) expect(write).not.toHaveBeenCalled();
});
it("does not read business data when its modules are disabled", async () => {
  open(new Set());
  expect(
    await screen.findByText("Chưa có chức năng quản lý yêu cầu được bật."),
  ).toBeInTheDocument();
  expect(api.getMyRequests).not.toHaveBeenCalled();
  expect(api.getTickets).not.toHaveBeenCalled();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
it("does not display an old account response after the account changes", async () => {
  let resolveOld!: (value: ReturnType<typeof response<MyRequestItem>>) => void;
  vi.mocked(api.getMyRequests).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
  );
  const view = open();
  viewer = account(["Employee"], "user-b");
  personal = [request("new-user")];
  view.rerender(
    <MemoryRouter>
      <ModuleProvider enabled={null}>
        <HomePage />
      </ModuleProvider>
    </MemoryRouter>,
  );
  const personalTable = await screen.findByRole("table", {name:"Phiếu gần đây của tôi"});
  expect(within(personalTable).getByRole("link", {name:"Yêu cầu new-user"})).toBeInTheDocument();
  await act(async () => resolveOld(response([request("old-user")])));
  expect(
    screen.queryByRole("link", { name: "Yêu cầu old-user" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("user-b");
});
