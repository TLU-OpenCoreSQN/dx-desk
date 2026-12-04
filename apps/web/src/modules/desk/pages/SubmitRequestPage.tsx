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
import { ArrowRight, Info, Laptop, LifeBuoy, type LucideIcon } from 'lucide-react';
import { useModules } from '../../ModuleContext';

interface RequestOption {
  to: string;
  icon: LucideIcon;
  title: string;
  text: string;
  examples: string;
}

const SUPPORT: RequestOption = {
  to: '/tickets/new',
  icon: LifeBuoy,
  title: 'Báo sự cố hoặc cần hỗ trợ',
  text: 'Có thứ đang không hoạt động, hoặc bạn cần IT giúp một việc.',
  examples: 'Mất mạng, VPN, lỗi phần mềm, quên mật khẩu, xin quyền truy cập, thiết bị đang dùng bị hỏng.',
};

const DEVICE: RequestOption = {
  to: '/device-requests?tao=1',
  icon: Laptop,
  title: 'Xin cấp thiết bị mới',
  text: 'Đề xuất thiết bị cho công việc. Quản lý đơn vị duyệt, IT chuẩn bị và bàn giao.',
  examples: 'Laptop, màn hình, bàn phím, chuột hoặc thiết bị khác.',
};

/** "Gửi yêu cầu": một cửa vào, người dùng chọn loại trước khi điền biểu mẫu tương ứng. */
export const SubmitRequestPage: React.FC = () => {
  const { modules } = useModules();
  const options = modules.some((m) => m.id === 'devices') ? [SUPPORT, DEVICE] : [SUPPORT];

  return (
    <div className="w-full max-w-4xl space-y-5">
      <header>
        <h1 className="dx-page-title">Gửi yêu cầu</h1>
        <p className="mt-1 text-sm text-content-muted">
          Chọn loại yêu cầu. Mọi yêu cầu đã gửi đều theo dõi được ở{' '}
          <Link to="/phieu-cua-toi" className="font-medium text-primary-ink underline-offset-2 hover:underline">
            Phiếu của tôi
          </Link>
          .
        </p>
      </header>

      <ul className="grid gap-3 sm:grid-cols-2" aria-label="Loại yêu cầu">
        {options.map(({ to, icon: Icon, title, text, examples }) => (
          <li key={to} className="min-w-0">
            <Link
              to={to}
              className="group flex h-full flex-col gap-3 rounded-lg border border-edge bg-surface p-5 transition-colors duration-150 hover:border-primary hover:bg-state-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-md bg-primary-tint text-primary-text">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <ArrowRight size={18} aria-hidden="true" className="text-content-subtle group-hover:text-primary-ink" />
              </span>
              <span className="min-w-0">
                <span className="block text-base font-semibold text-content group-hover:text-primary-ink">{title}</span>
                <span className="mt-1 block text-sm leading-relaxed text-content-muted">{text}</span>
              </span>
              <span className="mt-auto block border-t border-edge-subtle pt-3 text-[0.8125rem] leading-relaxed text-content-muted">
                <span className="font-medium text-content">Ví dụ:</span> {examples}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {options.length > 1 && (
        <p className="flex items-start gap-2.5 rounded-lg border border-edge bg-surface p-4 text-[0.8125rem] leading-relaxed text-content-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-status-info" aria-hidden="true" />
          <span>
            Thiết bị đang dùng bị hỏng hoặc chạy chậm? Chọn <strong className="font-semibold text-content">Báo sự cố</strong>{' '}
            với danh mục <strong className="font-semibold text-content">Sự cố thiết bị</strong>. Chỉ chọn{' '}
            <strong className="font-semibold text-content">Xin cấp thiết bị mới</strong> khi cần thêm hoặc thay thiết bị.
          </span>
        </p>
      )}
    </div>
  );
};
