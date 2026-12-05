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

import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Inbox, Info, KeyRound, Laptop, LifeBuoy, Mail, MessagesSquare, Wifi, Wrench, type LucideIcon } from 'lucide-react';
import { useOptionalAuth } from '../../../contexts/AuthContext';
import { useModules } from '../../ModuleContext';

interface RequestOption {
  to: string;
  icon: LucideIcon;
  badge: string;
  title: string;
  text: string;
  examples: string[];
  cta: string;
}

const SUPPORT: RequestOption = {
  to: '/tickets/new',
  icon: LifeBuoy,
  badge: 'Xử lý theo SLA',
  title: 'Báo sự cố hoặc cần hỗ trợ',
  text: 'Có thứ đang không hoạt động, hoặc bạn cần IT giúp một việc.',
  examples: ['Mất mạng / VPN', 'Lỗi phần mềm', 'Quên mật khẩu', 'Xin quyền truy cập', 'Thiết bị đang dùng hỏng'],
  cta: 'Tạo phiếu hỗ trợ',
};

const DEVICE: RequestOption = {
  to: '/device-requests?tao=1',
  icon: Laptop,
  badge: 'Quản lý đơn vị duyệt',
  title: 'Xin cấp thiết bị mới',
  text: 'Đề xuất thiết bị cho công việc. Quản lý đơn vị duyệt, IT chuẩn bị và bàn giao.',
  examples: ['Laptop', 'Màn hình', 'Bàn phím', 'Chuột', 'Thiết bị khác'],
  cta: 'Đề xuất thiết bị',
};

const COMMON_TOPICS: { icon: LucideIcon; label: string; desc: string }[] = [
  { icon: Wifi, label: 'Mạng nội bộ & VPN', desc: 'Không vào được Wi-Fi, mất kết nối VPN từ xa.' },
  { icon: KeyRound, label: 'Tài khoản & Quyền', desc: 'Đặt lại mật khẩu, mở khóa hoặc cấp quyền hệ thống.' },
  { icon: Mail, label: 'Email & Phần mềm', desc: 'Lỗi Outlook, Office, ứng dụng chuyên môn.' },
  { icon: Wrench, label: 'Sự cố phần cứng', desc: 'Máy tính chậm, máy in lỗi, màn hình không lên.' },
];

const FLOW_STEPS = [
  { step: '1', title: 'Gửi mô tả rõ ràng', desc: 'Chọn đúng loại yêu cầu, nêu hiện tượng lỗi hoặc lý do sử dụng.' },
  { step: '2', title: 'Phân loại & tiếp nhận', desc: 'Hệ thống chuyển đúng nhóm IT hoặc Quản lý đơn vị xem xét.' },
  { step: '3', title: 'Theo dõi tiến độ', desc: 'Nhận cập nhật trạng thái và trao đổi trực tiếp tại Phiếu của tôi.' },
];

/** "Gửi yêu cầu": một cửa vào, người dùng chọn loại trước khi điền biểu mẫu tương ứng. */
export const SubmitRequestPage: React.FC = () => {
  const { modules } = useModules();
  const auth = useOptionalAuth();
  const hasDevices = modules.some((m) => m.id === 'devices');
  const hasAssistant = Boolean(auth?.profile?.assistant_enabled);
  const options = hasDevices ? [SUPPORT, DEVICE] : [SUPPORT];

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-edge pb-3">
        <div className="min-w-0">
          <h1 className="dx-page-title">Gửi yêu cầu</h1>
          <p className="mt-0.5 text-sm text-content-muted">
            Chọn đúng loại yêu cầu để hệ thống chuyển thẳng tới bộ phận phụ trách.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasAssistant && (
            <Link
              to="/tro-ly"
              className="inline-flex min-h-[40px] lg:min-h-9 items-center gap-1.5 rounded-md border border-edge bg-surface px-3 text-[0.8125rem] font-medium text-content transition-colors hover:bg-state-hover hover:text-primary-ink"
            >
              <MessagesSquare className="h-4 w-4 text-primary-ink" aria-hidden="true" />
              Hỏi Trợ lý AI trước
            </Link>
          )}
          <Link
            to="/phieu-cua-toi"
            className="inline-flex min-h-[40px] lg:min-h-9 items-center gap-1.5 rounded-md border border-edge bg-surface px-3 text-[0.8125rem] font-medium text-content transition-colors hover:bg-state-hover hover:text-primary-ink"
          >
            <Inbox className="h-4 w-4 text-content-muted" aria-hidden="true" />
            Phiếu của tôi
          </Link>
        </div>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,1fr)]">
        {/* Cột trái: hai cửa vào chính + chủ đề phổ biến */}
        <div className="min-w-0 space-y-4">
          <section className="overflow-hidden rounded-lg border border-edge bg-surface" aria-label="Trung tâm yêu cầu">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge-subtle bg-surface-muted px-4 py-2.5">
              <h2 className="dx-section-title">Bạn cần IT hỗ trợ điều gì?</h2>
              <span className="text-xs text-content-muted">Chọn một loại bên dưới để bắt đầu</span>
            </div>
            <ul className={`grid gap-3 p-4 ${options.length > 1 ? 'sm:grid-cols-2' : 'grid-cols-1'}`} aria-label="Loại yêu cầu">
              {options.map(({ to, icon: Icon, badge, title, text, examples, cta }) => (
                <li key={to} className="min-w-0">
                  <Link
                    to={to}
                    className="group flex h-full flex-col gap-3 rounded-lg border border-edge bg-surface p-4 transition-colors duration-150 hover:border-primary hover:bg-state-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary-tint text-primary-text">
                        <Icon size={18} aria-hidden="true" />
                      </span>
                      <span className="rounded-sm border border-edge bg-surface-muted px-2 py-0.5 text-xs font-medium text-content-muted">
                        {badge}
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[0.9375rem] font-semibold text-content group-hover:text-primary-ink">
                        {title}
                      </span>
                      <span className="mt-1 block text-[0.8125rem] leading-relaxed text-content-muted">{text}</span>
                    </span>
                    <span className="flex flex-wrap gap-1.5 pt-0.5">
                      {examples.map((item) => (
                        <span
                          key={item}
                          className="rounded-sm bg-surface-muted px-2 py-0.5 text-xs text-content-muted"
                        >
                          {item}
                        </span>
                      ))}
                    </span>
                    <span className="mt-auto flex items-center justify-between border-t border-edge-subtle pt-2.5 text-[0.8125rem] font-semibold text-primary-ink">
                      <span>{cta}</span>
                      <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="overflow-hidden rounded-lg border border-edge bg-surface" aria-labelledby="common-issues-title">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge-subtle bg-surface-muted px-4 py-2.5">
              <h2 id="common-issues-title" className="text-sm font-semibold text-content">
                Tình huống hỗ trợ thường gặp
              </h2>
              <Link to="/tickets/new" className="text-xs font-medium text-primary-ink hover:underline">
                Mở biểu mẫu báo sự cố →
              </Link>
            </div>
            <ul className="grid gap-2.5 p-4 sm:grid-cols-2">
              {COMMON_TOPICS.map(({ icon: TopicIcon, label, desc }) => (
                <li key={label} className="min-w-0">
                  <Link
                    to="/tickets/new"
                    className="group flex h-full items-start gap-2.5 rounded-md border border-edge-subtle bg-background p-3 transition-colors hover:border-primary hover:bg-state-hover"
                  >
                    <TopicIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-[0.8125rem] font-semibold text-content group-hover:text-primary-ink">{label}</p>
                      <p className="mt-0.5 text-xs leading-snug text-content-muted">{desc}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Cột phải: Hướng dẫn phân biệt & Quy trình */}
        <aside className="space-y-4">
          {options.length > 1 && (
            <div className="rounded-lg border border-status-info-border bg-status-info-bg p-4 text-[0.8125rem] leading-relaxed text-content">
              <p className="flex items-center gap-2 font-semibold text-status-info">
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Phân biệt nhanh</span>
              </p>
              <p className="mt-1.5 text-content-muted">
                Thiết bị đang dùng bị hỏng hoặc chạy chậm? Chọn <strong className="font-semibold text-content">Báo sự cố</strong>{' '}
                với danh mục <strong className="font-semibold text-content">Sự cố thiết bị</strong>. Chỉ chọn{' '}
                <strong className="font-semibold text-content">Xin cấp thiết bị mới</strong> khi cần thêm hoặc thay thiết bị.
              </p>
            </div>
          )}

          <section className="rounded-lg border border-edge bg-surface p-4" aria-labelledby="request-flow-title">
            <h2 id="request-flow-title" className="text-sm font-semibold text-content">
              Quy trình xử lý yêu cầu
            </h2>
            <ol className="mt-3 space-y-3">
              {FLOW_STEPS.map(({ step, title, desc }) => (
                <li key={step} className="flex items-start gap-2.5">
                  <span
                    data-numeric
                    className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-sm bg-primary-tint text-xs font-semibold text-primary-text"
                  >
                    {step}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[0.8125rem] font-semibold text-content">{title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-content-muted">{desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
};
