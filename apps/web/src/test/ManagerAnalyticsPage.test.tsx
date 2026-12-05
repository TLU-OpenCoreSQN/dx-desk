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
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ManagerAnalyticsPage } from "../modules/data/pages/ManagerAnalyticsPage";
const mocks = vi.hoisted(() => ({
  roles: ["Manager"],
  summary: vi.fn(),
  analysis: vi.fn(),
  embed: vi.fn(),
}));
vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({ roles: mocks.roles }),
}));
vi.mock("../services/api", () => ({
  getAnalyticsSummary: mocks.summary,
  analyzeAnalytics: mocks.analysis,
  getAnalyticsEmbed: mocks.embed,
  // Bảng số liệu theo bộ lọc: các ca dưới đây chỉ kiểm tra phần SQL/AI/Metabase nên trả dữ liệu rỗng.
  getAnalyticsOverview: async () => ({ generated_at: "2026-12-05T08:00:00Z", totals: { total: 0, open: 0, resolved: 0, cancelled: 0, breached: 0, at_risk: 0, avg_resolution_hours: null },
    devices: { total: 0, pending: 0, approved: 0, rejected: 0, fulfilling: 0 }, by_status: [], by_priority: [], by_category: [], by_team: [] }),
  getCategories: async () => ({ data: [] }),
  getTeams: async () => ({ data: [] }),
}));
const snapshot = () => ({
  id: "sql-snapshot",
  generated_at: "2026-12-05T08:00:00Z",
  scope: "system",
  contains_synthetic: true,
  analysis_available: true,
  comparison: {
    latest_week: "2026-11-23",
    previous_week: "2026-11-16",
    latest_tickets: 5,
    previous_tickets: 0,
    change: 5,
    change_percent: null,
  },
  facts: [
    { id: "tickets.open", label: "Phiếu đang mở", value: 6, unit: "phiếu" },
    {
      id: "volume.change_percent",
      label: "Thay đổi số phiếu",
      value: null,
      unit: "%",
    },
  ],
});
const result = () => ({
  snapshot: snapshot(),
  generated_at: "2026-12-05T08:00:02Z",
  status: "complete",
  cached: false,
  analysis: {
    summary: {
      text: "Cần rà soát hàng chờ tiếp nhận.",
      evidence_ids: ["tickets.open"],
    },
    trends: [
      {
        title: "Tuần nền chưa có phiếu",
        text: "Chưa thể kết luận tỷ lệ tăng trưởng.",
        evidence_ids: ["tickets.open"],
      },
    ],
    recommendations: [
      {
        title: "Rà hàng chờ",
        text: "Ưu tiên nhận các phiếu còn mở.",
        priority: "high",
        evidence_ids: ["tickets.open"],
      },
    ],
  },
});
beforeEach(() => {
  vi.resetAllMocks();
  mocks.roles = ["Manager"];
  mocks.summary.mockResolvedValue(snapshot());
  mocks.embed.mockResolvedValue({ url: "https://reports.example/embed" });
  mocks.analysis.mockResolvedValue(result());
});
it.each(["Employee", "Agent"])(
  "does not request system aggregates or AI for %s",
  (role) => {
    mocks.roles = [role];
    render(
      <MemoryRouter>
        <ManagerAnalyticsPage />
      </MemoryRouter>,
    );
    expect(
      screen.getByText("Chỉ Quản lý được xem báo cáo vận hành."),
    ).toBeInTheDocument();
    expect(mocks.summary).not.toHaveBeenCalled();
    expect(mocks.analysis).not.toHaveBeenCalled();
    expect(mocks.embed).not.toHaveBeenCalled();
  },
);
it("waits for an explicit request and renders Vietnamese AI with SQL evidence, without raw JSON", async () => {
  render(
    <MemoryRouter>
      <ManagerAnalyticsPage />
    </MemoryRouter>,
  );
  await screen.findByText(/Tổng quan toàn hệ thống/);
  expect(screen.getByText(/So sánh tuần 23\/11\/2026 – 29\/11\/2026 với tuần 16\/11\/2026 – 22\/11\/2026/)).toBeInTheDocument();
  expect(mocks.analysis).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Phân tích số liệu" }));
  await screen.findByText("Cần rà soát hàng chờ tiếp nhận.");
  expect(screen.getByText("Ưu tiên cao")).toBeInTheDocument();
  expect(screen.getAllByText("6 phiếu")).toHaveLength(4);
  expect(screen.getByText("Chưa có dữ liệu")).toBeInTheDocument();
  expect(document.body.textContent).not.toContain("evidence_ids");
  expect(
    screen.getByTitle("Bảng báo cáo vận hành DX-Desk"),
  ).toBeInTheDocument();
});
it("prevents duplicate analysis, shows progress and retries safely after a provider failure", async () => {
  let reject!: (reason: Error) => void;
  mocks.analysis.mockImplementationOnce(
    () =>
      new Promise((_, failure) => {
        reject = failure;
      }),
  );
  render(
    <MemoryRouter>
      <ManagerAnalyticsPage />
    </MemoryRouter>,
  );
  const button = await screen.findByRole("button", {
    name: "Phân tích số liệu",
  });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  fireEvent.click(button);
  expect(mocks.analysis).toHaveBeenCalledTimes(1);
  expect(
    screen.getByText("AI đang đọc số liệu và nhận xét xu hướng… Có thể mất đến hai phút."),
  ).toBeInTheDocument();
  await act(async () => reject(new Error("Gateway AI không xác thực được.")));
  expect(
    await screen.findByText("Gateway AI không xác thực được."),
  ).toBeInTheDocument();
  expect(
    screen.getByTitle("Bảng báo cáo vận hành DX-Desk"),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Phân tích số liệu" }));
  await screen.findByText("Cần rà soát hàng chờ tiếp nhận.");
});
it("keeps SQL available without AI and reload clears old AI analysis", async () => {
  mocks.summary.mockResolvedValueOnce({
    ...snapshot(),
    analysis_available: false,
  });
  const view = render(
    <MemoryRouter>
      <ManagerAnalyticsPage />
    </MemoryRouter>,
  );
  await screen.findByText("Chưa cấu hình AI");
  expect(
    screen.getByRole("button", { name: "Phân tích số liệu" }),
  ).toBeDisabled();
  view.unmount();
  render(
    <MemoryRouter>
      <ManagerAnalyticsPage />
    </MemoryRouter>,
  );
  const button = await screen.findByRole("button", {
    name: "Phân tích số liệu",
  });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await screen.findByText("Cần rà soát hàng chờ tiếp nhận.");
  fireEvent.load(screen.getByTitle("Bảng báo cáo vận hành DX-Desk"));
  fireEvent.click(screen.getByRole("button", { name: "Tải lại báo cáo" }));
  await waitFor(() =>
    expect(
      screen.queryByText("Cần rà soát hàng chờ tiếp nhận."),
    ).not.toBeInTheDocument(),
  );
});
it("distinguishes no operational data and handles SQL and Metabase errors independently", async () => {
  mocks.embed.mockRejectedValue(new Error("Metabase chưa sẵn sàng"));
  mocks.summary.mockRejectedValueOnce(new Error("Chưa lấy được số liệu SQL"));
  mocks.analysis.mockResolvedValue({
    ...result(),
    analysis: null,
    status: "insufficient_data",
  });
  render(
    <MemoryRouter>
      <ManagerAnalyticsPage />
    </MemoryRouter>,
  );
  await screen.findByText("Chưa lấy được số liệu SQL");
  expect(screen.getByText("Metabase chưa sẵn sàng")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử tải số liệu lại" }));
  const button = await screen.findByRole("button", {
    name: "Phân tích số liệu",
  });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await screen.findByText("Chưa đủ dữ liệu");
});
it("aborts a pending client request on unmount without applying its late result", async () => {
  let signal: AbortSignal | undefined;
  mocks.analysis.mockImplementationOnce((value) => {
    signal = value;
    return new Promise(() => {});
  });
  const view = render(
    <MemoryRouter>
      <ManagerAnalyticsPage />
    </MemoryRouter>,
  );
  const button = await screen.findByRole("button", {
    name: "Phân tích số liệu",
  });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  view.unmount();
  expect(signal?.aborted).toBe(true);
});
