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

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import { Button, buttonClass } from "../../components/common/Button";
import { RoleBadge, StatusBadge } from "../../components/common/Badge";
import { Skeleton } from "../../components/common/Skeleton";
import {
  DataTable,
  DataTableBody,
  DataTableHead,
  Th,
  cellClass,
  rowClass,
} from "../../components/common/DataTable";
import type { UserProfile, UserRole } from "../../types/api";
import type { NavEntry } from "../registry";
import type { ModuleManifest } from "../types";
import {
  emptyHomeData,
  HOME_TIME_ZONE,
  homeNotices,
  homeSchedule,
  homeTasks,
  loadHomeData,
  monthSummary,
  requestHeading,
  requestLink,
  type HomeData,
} from "./homeDashboardData";

const dateLabel = (
  value: string | number | Date,
  options: Intl.DateTimeFormatOptions = {},
) =>
  new Date(value).toLocaleDateString("vi-VN", {
    timeZone: HOME_TIME_ZONE,
    ...options,
  });
function greeting(now: Date) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: HOME_TIME_ZONE,
    }).format(now),
  );
  return hour < 11
    ? "Chào buổi sáng"
    : hour < 14
      ? "Chào buổi trưa"
      : hour < 18
        ? "Chào buổi chiều"
        : "Chào buổi tối";
}
function Pending({ label }: { label: string }) {
  return (
    <div role="status" className="space-y-3 py-2">
      <span className="sr-only">{label}</span>
      <Skeleton decorative className="h-5 w-2/3" />
      <Skeleton decorative className="h-5 w-1/2" />
    </div>
  );
}
function Unavailable({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="py-2 text-sm text-content-muted">
      <p>Chưa tải được đầy đủ dữ liệu.</p>
      <Button className="mt-2" size="sm" variant="secondary" onClick={onRetry}>
        Thử lại
      </Button>
    </div>
  );
}
function SectionTitle({
  id,
  children,
  to,
  label,
}: {
  id: string;
  children: React.ReactNode;
  to?: string;
  label?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 id={id} className="dx-section-title">
        {children}
      </h2>
      {to && (
        <Link
          to={to}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-ink hover:underline lg:min-h-8"
        >
          {label || "Xem tất cả"}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

interface HomeDashboardProps {
  username: string | null;
  roles: UserRole[];
  profile: UserProfile | null;
  modules: ModuleManifest[];
  entries: NavEntry[];
}
export function HomeDashboard({
  username,
  roles,
  profile,
  modules,
  entries,
}: HomeDashboardProps) {
  const desk = modules.some((module) => module.id === "desk"),
    devices = modules.some((module) => module.id === "devices");
  const options = { desk, devices, roles };
  const [data, setData] = useState<HomeData>(emptyHomeData);
  const [loading, setLoading] = useState(desk || devices);
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const signature = [profile?.id, roles.join(","), desk, devices].join(":");
  useEffect(() => {
    if (!profile?.id) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(30000),
    ]);
    setLoading(true);
    void loadHomeData(options, signal)
      .then(
        (result) => {
          if (!controller.signal.aborted) setData(result);
        },
        () => {
          if (controller.signal.aborted) return;
          const failed = emptyHomeData();
          for (const section of Object.values(failed))
            section.error = "Không tải được dữ liệu.";
          setData(failed);
        },
      )
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // The parent remounts this view on identity/role/module changes; the signature also protects isolated use.
  }, [signature, attempt]);
  const reload = () => {
    setNow(new Date());
    setAttempt((value) => value + 1);
  };
  const allowed = (path: string) =>
    entries.find((entry) => !entry.external && entry.to === path);
  const personalTo = desk
    ? "/phieu-cua-toi"
    : devices
      ? "/device-requests"
      : undefined;
  const allErrors = Object.values(data).some((section) => section.error);
  const tasks = homeTasks(data, options),
    notices = homeNotices(data, options),
    schedule = homeSchedule(data, now);
  const month = monthSummary(data.personal.data, now);
  const period = dateLabel(now, { month: "long", year: "numeric" });
  const initials = (username || "DX")
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
  const monthValues = [
    { label: "Đã gửi", value: month.total },
    { label: "Đang xử lý", value: month.open },
    { label: "Đã xử lý", value: month.done },
    { label: "Đã hủy / từ chối", value: month.cancelled },
  ];
  const shortcuts = [
    "/gui-yeu-cau",
    "/phieu-cua-toi",
    roles.includes("Manager") ? "/approvals" : "/work-queue",
  ]
    .map(allowed)
    .filter((entry): entry is NavEntry => !!entry);
  return (
    <div className="w-full space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-edge bg-surface p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-tint text-sm font-semibold text-primary-ink"
          >
            {initials}
          </span>
          <div className="min-w-0">
            <h1 className="dx-page-title break-words">
              {greeting(now)}, {username || "bạn"}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-content-muted">
              <time dateTime={now.toISOString()}>
                {dateLabel(now, {
                  weekday: "long",
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })}
              </time>
              <span
                aria-label="Vai trò của bạn"
                className="flex flex-wrap gap-1"
              >
                {(roles.length ? roles : ["Employee"]).map((role) => (
                  <RoleBadge key={role} role={role} />
                ))}
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {shortcuts.map((entry, index) => (
            <Link
              key={entry.to}
              to={entry.to}
              className={buttonClass(
                index === 0 ? "primary" : "secondary",
                "sm",
              )}
            >
              {entry.label}
            </Link>
          ))}
          <Button
            size="sm"
            variant="ghost"
            onClick={reload}
            disabled={loading}
            aria-label="Làm mới trang chủ"
            leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
          >
            Làm mới
          </Button>
        </div>
      </header>
      {!desk && !devices ? (
        <p className="rounded-lg border border-edge bg-surface p-5 text-sm text-content-muted">
          Chưa có chức năng quản lý yêu cầu được bật.
        </p>
      ) : (
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_18rem] 2xl:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="min-w-0 space-y-4">
            <section
              aria-labelledby="home-tasks-title"
              className="rounded-lg border border-edge bg-surface p-5"
            >
              <SectionTitle id="home-tasks-title">Việc cần xử lý</SectionTitle>
              {loading ? (
                <Pending label="Đang tải công việc cần xử lý…" />
              ) : (
                <>
                  {tasks.length > 0 ? (
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {tasks.map((task) => (
                        <li key={task.id} className="min-w-0">
                          <Link
                            to={task.to}
                            className="flex min-h-14 items-center justify-between gap-3 rounded-md border border-edge bg-surface px-3 py-2 text-sm transition-colors hover:bg-state-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <span className="min-w-0 break-words">
                              {task.title}
                            </span>
                            <strong className="tabular-nums text-primary-ink">
                              {task.count}
                            </strong>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    !allErrors && (
                      <p className="flex items-center gap-2 text-sm text-content-muted">
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-status-success"
                          aria-hidden="true"
                        />
                        Không có công việc cần xử lý.
                      </p>
                    )
                  )}
                  {allErrors && <Unavailable onRetry={reload} />}
                </>
              )}
            </section>
            <section
              aria-labelledby="home-month-title"
              className="rounded-lg border border-edge bg-surface p-5"
            >
              <SectionTitle id="home-month-title">
                Việc trong {period}
              </SectionTitle>
              <p className="-mt-2 mb-4 text-sm text-content-muted">
                Các yêu cầu bạn đã gửi trong tháng, theo trạng thái hiện tại.
              </p>
              {loading ? (
                <Pending label="Đang tổng hợp việc trong tháng…" />
              ) : data.personal.error ? (
                <Unavailable onRetry={reload} />
              ) : (
                <>
                  <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    {monthValues.map((item) => (
                      <div
                        key={item.label}
                        className="min-w-0 rounded-md border border-edge-subtle bg-surface-muted p-3"
                      >
                        <dt className="text-xs text-content-muted">
                          {item.label}
                        </dt>
                        <dd className="mt-2 text-2xl font-semibold tabular-nums text-content">
                          {item.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {month.total === 0 && (
                    <p className="mt-3 text-sm text-content-muted">
                      Bạn chưa gửi yêu cầu nào trong tháng này.
                    </p>
                  )}
                </>
              )}
            </section>
            <section
              aria-labelledby="home-personal-title"
              className="rounded-lg border border-edge bg-surface p-5"
            >
              <SectionTitle id="home-personal-title" to={personalTo}>
                Phiếu của tôi
              </SectionTitle>
              {loading ? (
                <Pending label="Đang tải phiếu của bạn…" />
              ) : data.personal.error ? (
                <Unavailable onRetry={reload} />
              ) : data.personal.data.length === 0 ? (
                <p className="text-sm text-content-muted">
                  Bạn chưa gửi phiếu nào.
                </p>
              ) : (
                <DataTable label="Phiếu gần đây của tôi">
                  <DataTableHead>
                    <Th>Nội dung</Th>
                    <Th width="w-28">Loại</Th>
                    <Th width="w-32">Ngày gửi</Th>
                    <Th width="w-40">Trạng thái</Th>
                  </DataTableHead>
                  <DataTableBody>
                    {data.personal.data.slice(0, 6).map((item) => (
                      <tr
                        key={item.kind + ":" + item.id}
                        className={rowClass()}
                      >
                        <td className={cellClass({ span: true })}>
                          <Link
                            to={requestLink(item)}
                            className="font-medium text-primary-ink break-words hover:underline"
                          >
                            {requestHeading(item)}
                          </Link>
                        </td>
                        <td className={cellClass()}>
                          <span className="text-xs text-content-muted">
                            {item.kind === "ticket" ? "Hỗ trợ" : "Thiết bị"}
                          </span>
                        </td>
                        <td className={cellClass()}>
                          <time
                            dateTime={item.created_at}
                            className="text-xs text-content-muted tabular-nums"
                          >
                            {dateLabel(item.created_at, {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                            })}
                          </time>
                        </td>
                        <td className={cellClass()}>
                          <StatusBadge status={item.status} />
                        </td>
                      </tr>
                    ))}
                  </DataTableBody>
                </DataTable>
              )}
            </section>
          </div>
          <aside
            aria-label="Thông báo và lịch trình"
            className="min-w-0 space-y-4"
          >
            <section
              aria-labelledby="home-notifications-title"
              className="rounded-lg border border-edge bg-surface p-5"
            >
              <h2
                id="home-notifications-title"
                className="dx-section-title flex items-center gap-2"
              >
                <Bell
                  className="h-4 w-4 text-content-muted"
                  aria-hidden="true"
                />
                Thông báo
              </h2>
              <p className="mt-2 text-xs text-content-muted">
                Cập nhật từ các yêu cầu bạn được phép theo dõi.
              </p>
              {loading ? (
                <Pending label="Đang tải thông báo…" />
              ) : (
                <>
                  {notices.length > 0 ? (
                    <ul className="mt-3 max-h-80 overflow-y-auto divide-y divide-edge">
                      {notices.map((notice) => (
                        <li key={notice.id} className="min-w-0 py-3">
                          <Link
                            to={notice.to}
                            className="block break-words text-sm font-medium text-primary-ink hover:underline"
                          >
                            {notice.title}
                          </Link>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <StatusBadge status={notice.status} />
                            <time
                              dateTime={notice.at}
                              className="text-xs text-content-muted"
                            >
                              {dateLabel(notice.at, {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                              })}
                            </time>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    !allErrors && (
                      <p className="mt-4 text-sm text-content-muted">
                        Chưa có thông báo.
                      </p>
                    )
                  )}
                  {allErrors && (
                    <p
                      role="status"
                      className="mt-3 text-xs text-content-muted"
                    >
                      Một số cập nhật chưa tải được. Hãy làm mới để thử lại.
                    </p>
                  )}
                </>
              )}
            </section>
            <section
              aria-labelledby="home-schedule-title"
              className="rounded-lg border border-edge bg-surface p-5"
            >
              <h2
                id="home-schedule-title"
                className="dx-section-title flex items-center gap-2"
              >
                <CalendarDays
                  className="h-4 w-4 text-content-muted"
                  aria-hidden="true"
                />
                Lịch trình sắp tới
              </h2>
              <p className="mt-2 text-xs text-content-muted">
                Thời hạn xử lý phiếu trong 30 ngày tới.
              </p>
              {loading ? (
                <Pending label="Đang tải lịch trình…" />
              ) : data.assigned.error || data.approvals.error ? (
                <Unavailable onRetry={reload} />
              ) : schedule.length === 0 ? (
                <p className="mt-4 text-sm text-content-muted">
                  Không có lịch trình sắp tới.
                </p>
              ) : (
                <ol className="mt-3 space-y-4">
                  {schedule.map(({ ticket, due }) => (
                    <li
                      key={ticket.id}
                      className="flex min-w-0 items-start gap-3"
                    >
                      <time
                        dateTime={new Date(due).toISOString()}
                        className="shrink-0 rounded-md border border-edge bg-surface-muted px-2 py-2 text-xs font-semibold tabular-nums"
                      >
                        {dateLabel(due, { day: "2-digit", month: "2-digit" })}
                      </time>
                      <div className="min-w-0">
                        <Link
                          to={"/tickets/" + encodeURIComponent(ticket.id)}
                          className="block break-words text-sm font-medium text-primary-ink hover:underline"
                        >
                          {ticket.title}
                        </Link>
                        <p className="mt-1 text-xs text-content-muted">
                          {new Date(due).toLocaleTimeString("vi-VN", {
                            timeZone: HOME_TIME_ZONE,
                            hour: "2-digit",
                            minute: "2-digit",
                          })}{" "}
                          · Hạn xử lý
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
