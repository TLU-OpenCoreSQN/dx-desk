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

/*
 * Bảng dữ liệu ITSM dùng chung (TicketListPage, Bảng việc, Phê duyệt): thẻ <table> ngữ nghĩa với
 * <th scope="col">, hàng cao 44px, chữ căn trái, số và ngày căn phải (tabular-nums).
 * Khung là container: khi hẹp hơn ngưỡng `fit` (khung xem nhanh đang mở, hoặc màn hình nhỏ) mỗi hàng
 * chuyển thành thẻ gọn, tiêu đề cột ẩn; khi đủ rộng hiển thị đúng dạng bảng. Lớp dạng bảng dùng
 * biến thể `dt-table:` (khai báo trong index.css), không dùng `@3xl:` trực tiếp.
 */

/**
 * Ngưỡng chuyển sang dạng bảng, chọn theo tổng bề rộng các cột cố định (table-fixed):
 * sm = 48rem (tới ~33rem cột cố định), md = 60rem (tới ~45rem), lg = 68rem (tới ~53rem).
 * Chọn thấp hơn mức cần thì cột co giãn (Tiêu đề) bị ép tới mức chữ vỡ từng từ.
 */
export type DataTableFit = 'sm' | 'md' | 'lg';
const FIT_CONTAINER: Record<DataTableFit, string> = { sm: '@container/dt-sm', md: '@container/dt-md', lg: '@container/dt-lg' };

export function DataTable({ label, children, className = '', fit = 'sm' }: {
  label: string; children: React.ReactNode; className?: string; fit?: DataTableFit;
}) {
  return (
    <div className={`${FIT_CONTAINER[fit]} min-w-0 overflow-x-auto rounded-lg border border-edge bg-surface ${className}`}>
      <table aria-label={label} className="block w-full text-sm dt-table:table dt-table:table-fixed">
        {children}
      </table>
    </div>
  );
}

export function DataTableHead({ children }: { children: React.ReactNode }) {
  return (
    <thead className="hidden bg-surface-muted dt-table:table-header-group">
      <tr>{children}</tr>
    </thead>
  );
}

export function DataTableBody({ children }: { children: React.ReactNode }) {
  return <tbody className="block divide-y divide-edge dt-table:table-row-group dt-table:divide-y-0">{children}</tbody>;
}

type Align = 'left' | 'right';

export function Th({
  children,
  align = 'left',
  width,
  srOnly = false,
}: {
  children: React.ReactNode;
  align?: Align;
  /** Bề rộng cột cố định, ví dụ "w-28"; bỏ trống cho cột co giãn. */
  width?: string;
  srOnly?: boolean;
}) {
  return (
    <th
      scope="col"
      className={`h-10 border-b border-edge px-3 text-xs font-semibold text-content-muted first:pl-4 last:pr-4 ${
        align === 'right' ? 'text-right' : 'text-left'
      } ${width ?? ''}`}
    >
      {srOnly ? <span className="sr-only">{children}</span> : children}
    </th>
  );
}

/** Lớp cho <tr>: thẻ lưới trên khung hẹp, hàng bảng trên khung rộng. */
export function rowClass(selected = false): string {
  return `grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 px-4 py-3 transition-colors duration-150 motion-reduce:transition-none dt-table:table-row dt-table:p-0 ${
    selected ? 'bg-state-selected' : 'hover:bg-state-hover'
  }`;
}

/** Lớp cho <td>. `span` cho ô chiếm trọn chiều ngang thẻ khi khung hẹp. */
export function cellClass({ align = 'left', span = false }: { align?: Align; span?: boolean } = {}): string {
  return `block min-w-0 dt-table:table-cell dt-table:h-11 dt-table:border-b dt-table:border-edge dt-table:px-3 dt-table:py-2 dt-table:align-middle dt-table:first:pl-4 dt-table:last:pr-4 ${
    span ? 'col-span-2 dt-table:col-span-1' : ''
  } ${align === 'right' ? 'text-right' : 'text-left'}`;
}

/** Mã phiếu ngắn, font mono, chữ số cùng độ rộng. Mã đầy đủ ở thuộc tính title để sao chép khi cần. */
export function TicketCode({ id, className = '' }: { id: string; className?: string }) {
  return (
    <span data-numeric title={id} className={`font-mono text-xs text-content-muted ${className}`}>
      #{id.slice(0, 8)}
    </span>
  );
}
