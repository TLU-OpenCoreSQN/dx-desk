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

import { AlertTriangle, CheckCircle2, LogIn } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { Button } from "../../../components/common/Button";
import { useModules } from "../../ModuleContext";
import { navEntries } from "../../registry";
import { HomeDashboard } from "../HomeDashboard";

const BENEFITS = [
  "Gửi yêu cầu và theo dõi tiến độ ở cùng một nơi.",
  "Tra cứu lại lịch sử phiếu đã gửi.",
  "Không cần tài khoản riêng - dùng chung SSO của tổ chức.",
];

const STEPS = [
  {
    step: "1",
    title: "Đăng nhập bằng SSO",
    desc: "Xác thực bằng tài khoản do tổ chức cấp.",
  },
  {
    step: "2",
    title: "Gửi yêu cầu hỗ trợ",
    desc: "Chọn danh mục và mô tả điều bạn cần.",
  },
  {
    step: "3",
    title: "Theo dõi tiến độ",
    desc: "Xem lại nội dung và lịch sử xử lý.",
  },
];

export function HomePage() {
  const {
    isAuthenticated,
    isLoading,
    username,
    roles,
    profile,
    login,
    isKeycloakOffline,
  } = useAuth();
  const { modules } = useModules();

  if (!isAuthenticated) {
    return (
      <div className="w-full max-w-4xl space-y-6">
        <section
          aria-labelledby="home-hero-title"
          className="rounded-lg border border-edge bg-surface p-6 sm:p-8"
        >
          <h1 id="home-hero-title" className="dx-page-title">
            Hệ thống hỗ trợ IT nội bộ DX-Desk
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-content-muted">
            Gửi sự cố, theo dõi yêu cầu và đề xuất thiết bị trong một không gian
            duy nhất dành cho nhân viên.
          </p>

          <ul className="mt-5 space-y-2">
            {BENEFITS.map((benefit) => (
              <li
                key={benefit}
                className="flex items-start gap-2.5 text-sm text-content"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-status-success"
                  aria-hidden="true"
                />
                <span>{benefit}</span>
              </li>
            ))}
          </ul>

          {isKeycloakOffline && (
            <div
              id="sso-offline-note"
              role="status"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-status-warning-border bg-status-warning-bg p-3 text-sm text-status-warning"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-semibold">
                  Dịch vụ đăng nhập đang tạm thời gián đoạn.
                </p>
                <p className="mt-0.5 leading-relaxed">
                  Chưa thể mở trang đăng nhập, nút bên dưới tạm thời bị vô hiệu.
                  Vui lòng thử lại sau hoặc liên hệ bộ phận IT.
                </p>
              </div>
            </div>
          )}

          <Button
            variant="primary"
            className="mt-5 w-full sm:w-auto"
            onClick={() => void login()}
            disabled={isLoading || isKeycloakOffline}
            aria-describedby={
              isKeycloakOffline ? "sso-offline-note" : undefined
            }
            leftIcon={<LogIn size={18} />}
          >
            {isLoading
              ? "Đang kiểm tra đăng nhập…"
              : "Đăng nhập hệ thống (SSO)"}
          </Button>
          <p className="mt-3 text-xs leading-relaxed text-content-muted">
            {isKeycloakOffline
              ? "Trong lúc chờ, bạn vẫn có thể xem thông tin giới thiệu trên trang này."
              : "Sử dụng tài khoản do tổ chức cấp để tiếp tục."}
          </p>
        </section>

        <section aria-labelledby="support-steps-title">
          <h2 id="support-steps-title" className="dx-section-title">
            Quy trình hỗ trợ
          </h2>
          <ol className="mt-3 grid gap-3 sm:grid-cols-3">
            {STEPS.map(({ step, title, desc }) => (
              <li
                key={step}
                className="min-w-0 rounded-lg border border-edge bg-surface p-4"
              >
                <span
                  data-numeric
                  className="inline-flex h-6 w-6 items-center justify-center rounded-sm bg-primary-tint text-xs font-semibold text-primary-text"
                >
                  {step}
                </span>
                <h3 className="mt-2 text-sm font-semibold text-content">
                  {title}
                </h3>
                <p className="mt-1 text-[0.8125rem] leading-relaxed text-content-muted">
                  {desc}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    );
  }

  const entries = navEntries(modules, { isAuthenticated, roles, profile });
  const identity = [
    profile?.id,
    roles.join(","),
    modules.map((module) => module.id).join(","),
  ].join(":");
  return (
    <HomeDashboard
      key={identity}
      username={username}
      roles={roles}
      profile={profile}
      modules={modules}
      entries={entries}
    />
  );
}
