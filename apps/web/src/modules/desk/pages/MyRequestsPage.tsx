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

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Inbox, Laptop, LifeBuoy, PlusCircle, RefreshCw } from 'lucide-react';
import { getCategories, getMyRequests, getRequests } from '../../../services/api';
import { FilterBar, FilterField, DEVICE_STATUS_FILTER_OPTIONS, DEVICE_TYPE_FILTER_OPTIONS, PRIORITY_FILTER_OPTIONS, TICKET_STATUS_FILTER_OPTIONS, withAll } from '../../../components/common/FilterBar';
import { useDebounced, useUrlFilters } from '../../../lib/useUrlFilters';
import { DeviceType, MyRequestItem, MyRequestKind } from '../../../types/api';
import { PriorityBadge, StatusBadge } from '../../../components/common/Badge';
import { Button, buttonClass } from '../../../components/common/Button';
import { LoadingSpinner } from '../../../components/common/LoadingSpinner';
import { ErrorMessage } from '../../../components/common/ErrorMessage';
import { EmptyState } from '../../../components/common/EmptyState';
import { cellClass, DataTable, DataTableBody, DataTableHead, rowClass, TicketCode, Th } from '../../../components/common/DataTable';
import { useModules } from '../../ModuleContext';
import { RequestKindTabs } from '../../../components/common/RequestKindTabs';

const PAGE_SIZE = 25;

const DEVICE_LABELS: Record<DeviceType, string> = {
  laptop: 'Laptop',
  monitor: 'Màn hình',
  keyboard: 'Bàn phím',
  mouse: 'Chuột',
  other: 'Thiết bị khác',
};

function formatDate(isoString: string): { date: string; time: string; full: string } {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return { date: isoString, time: '', full: isoString };
  return {
    date: parsed.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    time: parsed.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    full: parsed.toLocaleString('vi-VN'),
  };
}

/** Tên hiển thị của một dòng: tiêu đề phiếu, hoặc "Laptop × 2" cho yêu cầu thiết bị. */
export function requestTitle(item: MyRequestItem): string {
  if (item.kind === 'ticket') return item.title ?? 'Phiếu hỗ trợ';
  const type = item.device_type ? DEVICE_LABELS[item.device_type] ?? item.device_type : 'Thiết bị';
  const label = item.device_name ? `${type}: ${item.device_name}` : type;
  return item.quantity && item.quantity > 1 ? `${label} × ${item.quantity}` : label;
}

function KindTag({ kind }: { kind: MyRequestKind }) {
  const Icon = kind === 'ticket' ? LifeBuoy : Laptop;
  return (
    <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-content">
      <Icon className="h-4 w-4 shrink-0 text-content-muted" aria-hidden="true" />
      {kind === 'ticket' ? 'Hỗ trợ' : 'Thiết bị'}
    </span>
  );
}

/** "Phiếu của tôi": phiếu hỗ trợ và yêu cầu thiết bị do chính người dùng gửi, mới nhất trước. */
export const MyRequestsPage: React.FC<{staff?: boolean; embedded?: boolean}> = ({staff = false, embedded = false}) => {
  const navigate = useNavigate();
  const { modules } = useModules();
  const devicesEnabled = modules.some((m) => m.id === 'devices');
  const [searchParams, setSearchParams] = useSearchParams();

  const rawKind = searchParams.get('loai');
  // Tắt module thiết bị thì chỉ còn phiếu hỗ trợ, không hiện bộ lọc loại.
  const kind: MyRequestKind | undefined = !devicesEnabled
    ? 'ticket'
    : rawKind === 'ticket' || rawKind === 'device'
      ? rawKind
      : undefined;
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  const filterState = useUrlFilters(['q', 'status', 'priority', 'category', 'device_type', 'from', 'to']);
  const debouncedQ = useDebounced(filterState.values.q.trim(), 300);
  const [categoryOptions, setCategoryOptions] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => { let alive = true; getCategories().then(r => { if (alive) setCategoryOptions((r.data ?? []).map(c => ({ value: c.id, label: c.name })).sort((a, b) => a.label.localeCompare(b.label, 'vi'))); }).catch(() => undefined); return () => { alive = false; }; }, []);
  const kindStatuses = [...(kind !== 'device' ? TICKET_STATUS_FILTER_OPTIONS : []), ...(kind !== 'ticket' ? DEVICE_STATUS_FILTER_OPTIONS : [])];
  const validStatus = kindStatuses.some(option => option.value === filterState.values.status) ? filterState.values.status : '';
  const filterKey = [debouncedQ, validStatus, filterState.values.priority, filterState.values.category, filterState.values.device_type, filterState.values.from, filterState.values.to].join('|');
  const [items, setItems] = useState<MyRequestItem[]>([]);
  const [total, setTotal] = useState<number | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const revision = useRef(0);

  const load = useCallback(async () => {
    const current = ++revision.current;
    setIsLoading(true);
    setError(null);
    try {
      const f = filterState.values;
      const res = await (staff ? getRequests : getMyRequests)(PAGE_SIZE, offset, kind, {
        q: debouncedQ, status: validStatus, priority: kind === 'device' ? '' : f.priority, category_id: kind === 'device' ? '' : f.category, device_type: kind === 'ticket' ? '' : f.device_type, created_from: f.from, created_to: f.to,
      });
      if (current !== revision.current) return;
      setItems(res.data || []);
      setTotal(res.total);
    } catch (err) {
      if (current !== revision.current) return;
      setItems([]);
      setTotal(undefined);
      setError(err);
    } finally {
      if (current === revision.current) setIsLoading(false);
    }
  }, [offset, kind, staff, filterKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void load();
    return () => {
      revision.current += 1;
    };
  }, [load]);

  const setParam = (updates: Record<string, string | undefined>, replace = true) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(updates)) {
          if (value === undefined || value === 'all' || (key === 'page' && Number(value) <= 1)) next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace },
    );
  };

  const pageCount = total !== undefined ? Math.max(1, Math.ceil(total / PAGE_SIZE)) : undefined;
  const hasNext = total === undefined ? items.length === PAGE_SIZE : offset + PAGE_SIZE < total;
  const pageLabel = pageCount ? `Trang ${page}/${pageCount}` : `Trang ${page}`;
  const summary = isLoading
    ? 'Đang tải dữ liệu...'
    : error
      ? 'Không thể tải danh sách yêu cầu.'
      : `${total ?? items.length} yêu cầu · ${pageLabel}`;

  const showTicketFields = kind !== 'device';
  const showDeviceFields = kind !== 'ticket' && devicesEnabled;
  const statusOptions = [...(showTicketFields ? TICKET_STATUS_FILTER_OPTIONS : []), ...(showDeviceFields ? DEVICE_STATUS_FILTER_OPTIONS : [])];
  const filterFields: FilterField[] = [
    { key: 'q', kind: 'search', label: 'Tìm kiếm', ariaLabel: 'Tìm yêu cầu', placeholder: 'Tìm tiêu đề, mã, danh mục hoặc tên thiết bị…' },
    { key: 'status', kind: 'select', label: 'Trạng thái', ariaLabel: 'Trạng thái', options: withAll('Tất cả trạng thái', statusOptions) },
    ...(showTicketFields ? [
      { key: 'priority', kind: 'select', label: 'Mức ưu tiên', options: withAll('Tất cả mức', PRIORITY_FILTER_OPTIONS) } as FilterField,
      { key: 'category', kind: 'select', label: 'Danh mục', options: withAll('Tất cả danh mục', categoryOptions) } as FilterField,
    ] : []),
    ...(showDeviceFields ? [{ key: 'device_type', kind: 'select', label: 'Loại thiết bị', options: withAll('Tất cả loại', DEVICE_TYPE_FILTER_OPTIONS) } as FilterField] : []),
    { key: 'from', kind: 'date', label: 'Gửi từ ngày' },
    { key: 'to', kind: 'date', label: 'Gửi đến ngày' },
  ];
  const filtersActive = Object.values(filterState.values).some(Boolean);
  const filterBar = <FilterBar ariaLabel="Tìm kiếm và lọc yêu cầu" fields={filterFields} values={{ ...filterState.values, status: validStatus }}
    onChange={filterState.set} onReset={() => filterState.reset()} summary={isLoading ? undefined : error ? undefined : `${total ?? items.length} yêu cầu`} />;

  let body: React.ReactNode;
  if (isLoading) {
    body = <LoadingSpinner label="Đang tải các yêu cầu bạn đã gửi..." />;
  } else if (error) {
    body = <ErrorMessage error={error} onRetry={() => void load()} title="Không thể tải danh sách yêu cầu" />;
  } else if (items.length === 0 && filtersActive && offset === 0) {
    body = (
      <EmptyState title="Không có yêu cầu nào khớp bộ lọc" description="Thử bỏ bớt điều kiện lọc hoặc mở rộng khoảng ngày."
        actionText="Xóa bộ lọc" onAction={() => filterState.reset()} icon={<Inbox className="h-6 w-6 text-content-muted" aria-hidden="true" />} />
    );
  } else if (items.length === 0) {
    body = offset > 0 ? (
      <EmptyState
        title="Trang này không còn yêu cầu"
        description="Hãy quay lại trang trước để xem các yêu cầu còn lại."
        actionText="Quay lại trang trước"
        onAction={() => setParam({ page: String(page - 1) }, false)}
        icon={<Inbox className="h-6 w-6 text-content-muted" aria-hidden="true" />}
      />
    ) : (
      <EmptyState
        title={staff ? 'Chưa có phiếu trong phạm vi được xem' : kind === 'device' ? 'Bạn chưa xin cấp thiết bị nào' : kind === 'ticket' ? 'Bạn chưa gửi phiếu hỗ trợ nào' : 'Bạn chưa gửi yêu cầu nào'}
        description="Khi cần IT hỗ trợ hoặc cần thêm thiết bị, hãy gửi yêu cầu. Mọi yêu cầu đã gửi sẽ hiện ở đây."
        actionText="Gửi yêu cầu"
        onAction={() => navigate('/gui-yeu-cau')}
        icon={<Inbox className="h-6 w-6 text-content-muted" aria-hidden="true" />}
      />
    );
  } else {
    body = (
      <DataTable label="Các yêu cầu bạn đã gửi" fit="md">
        <DataTableHead>
          <Th width="w-28">Loại</Th>
          <Th width="w-24">Mã</Th>
          <Th>Nội dung</Th>
          <Th width="w-28">Ưu tiên</Th>
          <Th width="w-40">Trạng thái</Th>
          <Th width="w-36" align="right">Gửi lúc</Th>
        </DataTableHead>
        <DataTableBody>
          {items.map((item) => {
            const created = formatDate(item.created_at);
            const href = item.kind === 'ticket' ? `/tickets/${encodeURIComponent(item.id)}` : '/device-requests';
            const detail = item.kind === 'ticket' ? item.category_name : 'Yêu cầu cấp thiết bị';
            return (
              <tr key={`${item.kind}-${item.id}`} className={rowClass()}>
                <td className={`${cellClass()} order-2 dt-table:order-none`}>
                  <KindTag kind={item.kind} />
                </td>
                <td className={`${cellClass()} order-3 dt-table:order-none`}>
                  <TicketCode id={item.id} />
                </td>
                <td className={`${cellClass({ span: true })} order-1 dt-table:order-none`}>
                  <Link
                    to={href}
                    className="block max-w-full rounded-sm text-sm font-semibold text-content hover:text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <span className="line-clamp-2 break-words">{requestTitle(item)}</span>
                  </Link>
                  {detail && <p className="mt-0.5 truncate text-xs text-content-muted">{detail}</p>}
                </td>
                <td className={`${cellClass()} order-4 dt-table:order-none`}>
                  {item.priority ? <PriorityBadge priority={item.priority} /> : <span className="hidden text-xs text-content-muted dt-table:inline" aria-label="Không áp dụng">—</span>}
                </td>
                <td className={`${cellClass()} order-5 dt-table:order-none`}>
                  <StatusBadge status={item.status} />
                </td>
                <td className={`${cellClass()} order-6 dt-table:order-none dt-table:text-right`}>
                  <time dateTime={item.created_at} title={created.full} className="tabular-nums text-xs text-content-muted whitespace-nowrap">
                    {created.date} · {created.time}
                  </time>
                </td>
              </tr>
            );
          })}
        </DataTableBody>
      </DataTable>
    );
  }

  return (
    <div className={embedded ? 'w-full space-y-3' : 'mx-auto w-full max-w-[1440px] space-y-3'}>
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex items-baseline gap-2">
            <h2 className="sr-only">Tất cả phiếu</h2>
            <p className="sr-only">
              {staff ? 'Phiếu hỗ trợ và yêu cầu thiết bị bạn có quyền xem, mới nhất trước.' : 'Phiếu hỗ trợ bạn đã gửi, mới nhất trước.'}
            </p>
            <p aria-live="polite" className="text-[0.8125rem] text-content-muted">{summary}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => void load()} disabled={isLoading} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
              Làm mới
            </Button>
            <Link to="/gui-yeu-cau" className={`${buttonClass('primary', 'sm')} gap-1.5`}>
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Gửi yêu cầu
            </Link>
          </div>
        </div>
      ) : (
        <>
          <header className="flex flex-wrap items-end justify-between gap-3 border-b border-edge pb-3">
            <div className="min-w-0">
              <h1 className="dx-page-title">Phiếu của tôi</h1>
              <p className="mt-0.5 text-sm text-content-muted">
                {staff ? 'Phiếu hỗ trợ và yêu cầu thiết bị bạn có quyền xem, mới nhất trước.' : devicesEnabled ? 'Phiếu hỗ trợ và yêu cầu thiết bị bạn đã gửi, mới nhất trước.' : 'Phiếu hỗ trợ bạn đã gửi, mới nhất trước.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => void load()} disabled={isLoading} leftIcon={<RefreshCw className="h-4 w-4" />}>
                Làm mới
              </Button>
              <Link to="/gui-yeu-cau" className={`${buttonClass('primary')} gap-2`}>
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Gửi yêu cầu
              </Link>
            </div>
          </header>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {devicesEnabled ? (
              <RequestKindTabs value={kind ?? 'all'} onChange={value => setParam({loai:value,page:undefined})} />
            ) : <span />}
            <p aria-live="polite" className="text-[0.8125rem] text-content-muted">{summary}</p>
          </div>
        </>
      )}

      {filterBar}

      {body}

      {!isLoading && !error && (offset > 0 || hasNext) && (
        <nav aria-label="Phân trang danh sách yêu cầu" className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary" disabled={offset === 0} onClick={() => setParam({ page: String(page - 1) }, false)}>
            Trang trước
          </Button>
          <span data-numeric className="text-[0.8125rem] text-content-muted">{pageLabel}</span>
          <Button variant="secondary" disabled={!hasNext} onClick={() => setParam({ page: String(page + 1) }, false)}>
            Trang sau
          </Button>
        </nav>
      )}
    </div>
  );
};
