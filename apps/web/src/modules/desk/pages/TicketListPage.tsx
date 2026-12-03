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

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Inbox,
  Kanban,
  LayoutList,
  PlusCircle,
  RefreshCw,
  Search,
  SearchX,
  Tag,
  UserCheck,
  X,
} from 'lucide-react';
import { getTickets, getCategories, claimTicket, ApiClientError } from '../../../services/api';
import { Ticket, Category, TicketFilters, TicketPriority } from '../../../types/api';
import { PriorityBadge, StatusBadge } from '../../../components/common/Badge';
import { LoadingSpinner } from '../../../components/common/LoadingSpinner';
import { ErrorMessage } from '../../../components/common/ErrorMessage';
import { EmptyState } from '../../../components/common/EmptyState';
import { TicketKanbanBoard } from '../../../components/workflow';
import { useAuth } from '../../../contexts/AuthContext';

const PAGE_SIZE = 25;
/** Chờ người dùng gõ xong rồi mới gọi API tìm kiếm phía máy chủ. */
const SEARCH_DEBOUNCE_MS = 300;

/** Desktop column track (minimum md row height comes from the row link classes). */
const TABLE_GRID = 'lg:grid-cols-[84px_minmax(0,1fr)_104px_140px_120px_116px]';
/** Mobile card track: code | flexible middle | right-aligned meta. */
const MOBILE_GRID = 'grid-cols-[auto_minmax(0,1fr)_auto]';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

const VALID_PRIORITIES = ['all', 'critical', 'high', 'normal', 'low'];
const VALID_STATUSES = [
  'all',
  'new',
  'triaged',
  'assigned',
  'cancelled',
  'in_progress',
  'waiting_user',
  'pending_approval',
  'resolved',
  'closed',
];

interface DateParts {
  date: string;
  time: string;
  full: string;
}

function formatDateParts(isoString: string): DateParts {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return { date: isoString, time: '', full: isoString };
  }
  return {
    date: parsed.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }),
    time: parsed.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    full: parsed.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

const shortTicketId = (id: string) => id.slice(0, 8);

export const TicketListPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { roles } = useAuth();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [categories, setCategories] = useState<Record<string, Category>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<unknown>(null);
  /** Tổng số phiếu khớp bộ lọc trên toàn bộ dữ liệu (API trả `total`). */
  const [total, setTotal] = useState<number | undefined>(undefined);
  // Trạng thái thao tác "Nhận xử lý" trên Kanban.
  const [claimBusyId, setClaimBusyId] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<unknown>(null);
  const [claimNotice, setClaimNotice] = useState<string | null>(null);
  const claimInFlight = useRef(false);

  // URL query parameter synchronization
  const qParam = searchParams.get('q') ?? '';
  const rawPriority = searchParams.get('priority') ?? 'all';
  const filterPriority = VALID_PRIORITIES.includes(rawPriority) ? rawPriority : 'all';
  const rawStatus = searchParams.get('status') ?? 'all';
  const filterStatus = VALID_STATUSES.includes(rawStatus) ? rawStatus : 'all';
  const pageParam = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const offset = (pageParam - 1) * PAGE_SIZE;
  const viewParam = searchParams.get('view') ?? 'table';
  const viewMode = viewParam === 'kanban' ? 'kanban' : 'table';

  // Local state for immediate zero-latency search input responsiveness
  const [searchQuery, setSearchQuery] = useState<string>(qParam);

  useEffect(() => {
    setSearchQuery(qParam);
  }, [qParam]);

  const [debouncedQ, setDebouncedQ] = useState<string>(qParam.trim());
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(qParam.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [qParam]);

  // Lọc phía máy chủ trên toàn bộ phiếu người dùng được xem, không chỉ 25 dòng của trang hiện tại.
  const filters = useMemo<TicketFilters>(() => {
    const next: TicketFilters = {};
    if (debouncedQ) next.q = debouncedQ;
    if (filterPriority !== 'all') next.priority = filterPriority as TicketPriority;
    if (filterStatus !== 'all') next.status = filterStatus;
    return next;
  }, [debouncedQ, filterPriority, filterStatus]);

  const updateSearchParams = useCallback(
    (updates: Record<string, string | number | undefined | null>, replace = true) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(updates)) {
            if (
              value === undefined ||
              value === null ||
              value === '' ||
              value === 'all' ||
              (key === 'page' && Number(value) <= 1) ||
              (key === 'view' && value === 'table')
            ) {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          }
          return next;
        },
        { replace }
      );
    },
    [setSearchParams]
  );

  const isStaff = roles.includes('Agent') || roles.includes('Manager');
  const requestRevision = useRef(0);

  const loadData = useCallback(async (currentOffset: number, currentFilters: TicketFilters) => {
    const revision = ++requestRevision.current;
    setIsLoading(true);
    setError(null);
    try {
      const [ticketRes, categoryRes] = await Promise.allSettled([
        getTickets(PAGE_SIZE, currentOffset, currentFilters),
        getCategories(),
      ]);

      if (revision !== requestRevision.current) return;

      if (ticketRes.status === 'fulfilled') {
        setTickets(ticketRes.value.data || []);
        setTotal(ticketRes.value.total);
      } else {
        throw ticketRes.reason;
      }

      if (categoryRes.status === 'fulfilled' && categoryRes.value.data) {
        const catMap: Record<string, Category> = {};
        for (const cat of categoryRes.value.data) {
          catMap[cat.id] = cat;
        }
        setCategories(catMap);
      }
    } catch (err) {
      if (revision !== requestRevision.current) return;
      setTickets([]);
      setTotal(undefined);
      setError(err);
    } finally {
      if (revision === requestRevision.current) setIsLoading(false);
    }
  }, []);

  const reload = useCallback(() => loadData(offset, filters), [loadData, offset, filters]);

  useEffect(() => {
    void reload();
    return () => {
      requestRevision.current += 1;
    };
  }, [reload]);

  const handleClaim = async (ticket: Ticket) => {
    if (claimInFlight.current) return;
    claimInFlight.current = true;
    setClaimBusyId(ticket.id);
    setClaimError(null);
    setClaimNotice(null);
    try {
      await claimTicket(ticket.id);
      setClaimNotice('Đã nhận phiếu. Phiếu có trong hàng đợi Đang phụ trách.');
      await reload();
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 409) {
        setClaimNotice('Phiếu vừa được người khác cập nhật. Danh sách đã được tải lại; hãy kiểm tra trước khi thao tác tiếp.');
        await reload();
      } else {
        setClaimError(err);
      }
    } finally {
      claimInFlight.current = false;
      setClaimBusyId(null);
    }
  };

  const hasActiveFilters =
    qParam.trim() !== '' || filterPriority !== 'all' || filterStatus !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    // Đổi bộ lọc thì kết quả khác hẳn, nên luôn quay về trang 1.
    updateSearchParams({ q: undefined, priority: undefined, status: undefined, page: undefined });
  };

  const isFirstPage = offset === 0;
  const isLastPage = total !== undefined ? offset + tickets.length >= total : tickets.length < PAGE_SIZE;
  const canPaginate = tickets.length > 0 || offset > 0;

  const handlePrevPage = () => {
    if (!isLoading && offset >= PAGE_SIZE) {
      const prevPage = pageParam - 1;
      updateSearchParams({ page: prevPage > 1 ? prevPage : undefined }, false);
    }
  };

  const handleNextPage = () => {
    if (!isLoading && !isLastPage) {
      updateSearchParams({ page: pageParam + 1 }, false);
    }
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    updateSearchParams({ q: value || undefined, page: undefined });
  };

  const handlePriorityChange = (value: string) => {
    updateSearchParams({ priority: value === 'all' ? undefined : value, page: undefined });
  };

  const handleStatusChange = (value: string) => {
    updateSearchParams({ status: value === 'all' ? undefined : value, page: undefined });
  };

  const resultSummary = total !== undefined
    ? `${total} phiếu${hasActiveFilters ? ' khớp bộ lọc' : ''}`
    : `${tickets.length} phiếu trên trang này`;

  return (
    <div className="w-full space-y-5">
      {/* Page title & primary actions */}
      <div className="flex flex-col gap-3 border-b border-edge-subtle pb-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="dx-page-title">
              Danh sách phiếu yêu cầu IT
            </h1>
            <span className="inline-flex items-center rounded-[4px] border border-primary-border bg-primary-tint px-2.5 py-0.5 text-[11px] font-semibold text-primary-text ">
              {isStaff ? 'Toàn bộ phiếu' : 'Phiếu của tôi'}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-content-muted">
            Mỗi trang hiển thị tối đa {PAGE_SIZE} phiếu. Tìm kiếm và bộ lọc áp dụng trên toàn bộ
            phiếu bạn được xem.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div role="group" aria-label="Chế độ xem" className="inline-flex rounded-md border border-edge bg-surface p-0.5 ">
            <button
              type="button"
              aria-pressed={viewMode === 'table'}
              onClick={() => updateSearchParams({ view: undefined })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[4px] transition-colors ${
                viewMode === 'table'
                  ? 'bg-primary text-white '
                  : 'text-content-muted hover:text-content hover:bg-surface-muted'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bảng danh sách</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'kanban'}
              onClick={() => updateSearchParams({ view: 'kanban' })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[4px] transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-primary text-white '
                  : 'text-content-muted hover:text-content hover:bg-surface-muted'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kanban luồng việc</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void reload()}
            disabled={isLoading}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[6px] border border-edge-subtle bg-surface px-3.5 text-xs font-semibold text-content transition-all hover:bg-surface-muted hover:border-edge disabled:cursor-not-allowed disabled:text-content-subtle sm:min-h-[38px] ${FOCUS_RING}`}
            title="Làm mới danh sách"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-content-muted ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>

          <Link
            to="/tickets/new"
            className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-[6px] bg-primary hover:bg-primary-hover active:bg-primary-active px-4 text-sm font-semibold text-white transition-all active:scale-[0.98] sm:min-h-[38px] ${FOCUS_RING}`}
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>Tạo phiếu mới</span>
          </Link>
        </div>
      </div>

      {/* Consolidated toolbar: search + filters + clear + result count */}
      <section
        aria-label="Tìm kiếm và lọc phiếu"
        className="rounded-[8px] border border-edge-subtle bg-surface p-4 transition-all"
      >
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="ticket-search"
              className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-content-muted"
            >
              Tìm kiếm
            </label>
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-subtle"
                aria-hidden="true"
              />
              <input
                id="ticket-search"
                type="text"
                aria-label="Tìm phiếu"
                placeholder="Tìm theo mã, tiêu đề, mô tả, người yêu cầu..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="min-h-[42px] w-full rounded-[6px] border border-edge-subtle bg-surface-sidebar py-2 pl-9 pr-10 text-xs text-content placeholder:text-content-subtle focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary transition-all sm:min-h-[38px]"
              />
              {searchQuery !== '' && (
                <button
                  type="button"
                  onClick={() => handleSearchChange('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className={`absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[4px] text-content-subtle transition-colors hover:bg-surface-muted hover:text-content ${FOCUS_RING}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-end sm:gap-3">
            <div className="min-w-0">
              <label
                htmlFor="ticket-filter-priority"
                className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-content-muted"
              >
                Ưu tiên
              </label>
              <select
                id="ticket-filter-priority"
                aria-label="Mức ưu tiên"
                value={filterPriority}
                onChange={(e) => handlePriorityChange(e.target.value)}
                className="min-h-[42px] w-full rounded-[6px] border border-edge-subtle bg-surface-sidebar px-3 py-1.5 text-xs text-content focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary transition-all sm:min-h-[38px] sm:w-[168px]"
              >
                <option value="all">Tất cả ưu tiên</option>
                <option value="critical">Khẩn cấp</option>
                <option value="high">Cao</option>
                <option value="normal">Bình thường</option>
                <option value="low">Thấp</option>
              </select>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="ticket-filter-status"
                className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-content-muted"
              >
                Trạng thái
              </label>
              <select
                id="ticket-filter-status"
                aria-label="Trạng thái"
                value={filterStatus}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="min-h-[42px] w-full rounded-[6px] border border-edge-subtle bg-surface-sidebar px-3 py-1.5 text-xs text-content focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary transition-all sm:min-h-[38px] sm:w-[176px]"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="new">Mới tạo</option>
                <option value="triaged">Đã phân loại</option>
                <option value="assigned">Đã phân công</option>
                <option value="cancelled">Đã hủy</option>
                <option value="in_progress">Đang xử lý</option>
                <option value="waiting_user">Chờ phản hồi</option>
                <option value="pending_approval">Chờ phê duyệt</option>
                <option value="resolved">Đã giải quyết</option>
                <option value="closed">Đã đóng</option>
              </select>
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[6px] border border-edge-subtle bg-surface-warm px-3 text-xs font-semibold text-content transition-all hover:bg-surface-muted sm:min-h-[38px] ${FOCUS_RING}`}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bỏ lọc</span>
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] leading-relaxed border-t border-edge-subtle pt-2.5">
          <p aria-live="polite" className="font-semibold text-content">
            {isLoading
              ? 'Đang tải dữ liệu...'
              : error
                ? 'Không thể tải danh sách phiếu.'
                : tickets.length > 0
                  ? resultSummary
                  : 'Không có phiếu nào'}
          </p>
          <p className="text-content-subtle">Tìm và lọc trên toàn bộ phiếu bạn được xem.</p>
        </div>
      </section>

      {/* Ticket list */}
      {isLoading ? (
        <LoadingSpinner label="Đang tải danh sách phiếu từ máy chủ..." />
      ) : error ? (
        <ErrorMessage
          error={error}
          onRetry={() => void reload()}
          title="Không thể tải danh sách phiếu yêu cầu"
        />
      ) : tickets.length === 0 ? (
        tickets.length === 0 && offset > 0 && !hasActiveFilters ? (
          <EmptyState
            title="Trang này không còn phiếu"
            description="Hãy quay lại trang trước để xem các phiếu đã tải."
            actionText="Quay lại trang trước"
            onAction={handlePrevPage}
            icon={<Inbox className="h-6 w-6 text-content-muted" aria-hidden="true" />}
          />
        ) : tickets.length === 0 && !hasActiveFilters ? (
          <EmptyState
            title="Chưa có phiếu yêu cầu nào"
            description="Hệ thống chưa ghi nhận phiếu hỗ trợ IT nào trong danh mục này. Bạn có thể tạo phiếu mới để gửi sự cố tới bộ phận hỗ trợ."
            actionText="Tạo phiếu hỗ trợ ngay"
            onAction={() => navigate('/tickets/new')}
            icon={<Inbox className="h-6 w-6 text-content-muted" aria-hidden="true" />}
          />
        ) : (
          <EmptyState
            title="Không tìm thấy kết quả phù hợp"
            description={
              offset > 0
                ? 'Trang này không còn phiếu nào khớp bộ lọc. Hãy quay lại trang trước hoặc xóa bộ lọc.'
                : 'Không có phiếu nào khớp với từ khóa hoặc bộ lọc hiện tại. Hãy đổi từ khóa hoặc xóa bộ lọc.'
            }
            actionText="Xóa bộ lọc"
            onAction={resetFilters}
            icon={<SearchX className="h-6 w-6 text-content-muted" aria-hidden="true" />}
          />
        )
      ) : viewMode === 'kanban' ? (
        <div className="space-y-3">
          {claimNotice && (
            <p role="status" className="rounded-md border border-status-success-border bg-status-success-bg p-3 text-sm text-status-success">
              {claimNotice}
            </p>
          )}
          {claimError != null && <ErrorMessage error={claimError} title="Không nhận được phiếu" />}
          <TicketKanbanBoard
            tickets={tickets}
            onTicketClick={(t) => navigate(`/tickets/${encodeURIComponent(t.id)}`)}
            canClaim={(t) => isStaff && t.status === 'assigned' && !t.assigned_to}
            busyTicketId={claimBusyId}
            onClaimTicket={handleClaim}
          />
        </div>
      ) : (
        // `overflow-clip`, không phải `overflow-hidden`: hidden biến khung này thành vùng cuộn của
        // header sticky, header bị ghim cách mép khung 56px và đè lên phiếu đầu tiên.
        <div
          data-testid="ticket-table"
          className="rounded-[8px] border border-edge-subtle bg-surface overflow-clip"
        >
          {/* Sticky column header (desktop only, sticks below the app header) */}
          <div
            aria-hidden="true"
            className={`dx-ticket-list-header sticky top-14 z-20 hidden border-b border-edge-subtle bg-[color-mix(in_srgb,var(--color-primary-tint)_35%,var(--color-surface-warm))] px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-content-muted lg:grid lg:gap-x-4 ${TABLE_GRID}`}
          >
            <span>Mã phiếu</span>
            <span>Tiêu đề</span>
            <span>Ưu tiên</span>
            <span>Trạng thái</span>
            <span>Người xử lý</span>
            <span>Thời gian</span>
          </div>

          <ul
            aria-label="Danh sách phiếu yêu cầu"
            className="dx-ticket-list divide-y divide-edge-subtle bg-surface"
          >
            {tickets.map((ticket) => {
              const categoryName = categories[ticket.category_id]?.name || 'Chưa xác định';
              const created = formatDateParts(ticket.created_at);
              const ticketHref = `/tickets/${ticket.id}`;

              return (
                <li key={ticket.id}>
                  {/* The whole row is a real link: middle-click / Ctrl+click open a new tab. */}
                  <Link
                    to={ticketHref}
                    className={`group grid min-h-[44px] items-start gap-x-3 gap-y-1.5 px-4 py-3.5 transition-all hover:bg-state-hover focus-visible:bg-state-selected focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary lg:min-h-[58px] lg:items-center lg:gap-x-4 lg:gap-y-0 lg:py-0 ${MOBILE_GRID} ${TABLE_GRID}`}
                  >
                    {/* Short ticket code */}
                    <div className="col-start-1 row-start-1 lg:col-auto lg:row-auto">
                      <span
                        title={ticket.id}
                        className="inline-flex items-center rounded-[4px] border border-edge-subtle bg-surface-muted px-1.5 py-0.5 tabular-nums text-[10px] font-bold tracking-tight text-content-muted group-hover:border-primary-border group-hover:bg-primary-tint group-hover:text-primary-text transition-colors"
                      >
                        #{shortTicketId(ticket.id)}
                      </span>
                    </div>

                    {/* Title (2 lines max) + category */}
                    <div className="col-span-3 row-start-2 min-w-0 lg:col-span-1 lg:col-auto lg:row-auto">
                      <p
                        title={ticket.title}
                        className="line-clamp-2 text-sm font-semibold leading-snug text-content transition-colors group-hover:text-primary-ink"
                      >
                        {ticket.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-content-muted">
                        <Tag className="h-3 w-3 shrink-0 text-content-subtle" aria-hidden="true" />
                        <span className="truncate">{categoryName}</span>
                      </p>
                    </div>

                    {/* Priority */}
                    <div className="col-start-1 row-start-3 justify-self-start lg:col-auto lg:row-auto">
                      <PriorityBadge priority={ticket.priority} />
                    </div>

                    {/* Status */}
                    <div className="col-start-3 row-start-1 justify-self-end lg:col-auto lg:row-auto lg:justify-self-start">
                      <StatusBadge status={ticket.status} />
                    </div>

                    {/* Assignee */}
                    <div className="col-start-2 row-start-3 min-w-0 lg:col-auto lg:row-auto">
                      {ticket.assigned_to ? (
                        <span className="flex items-center gap-1.5 text-[11px] text-content-muted lg:text-xs">
                          <UserCheck
                            className="h-3.5 w-3.5 shrink-0 text-primary-ink"
                            aria-hidden="true"
                          />
                          <span
                            className="truncate font-semibold text-content"
                            title={ticket.assignee_name || ticket.assigned_to}
                          >
                            {ticket.assignee_name || ticket.assigned_to}
                          </span>
                        </span>
                      ) : (
                        <span className="text-[11px] italic text-content-subtle lg:text-xs">
                          Chưa phân công
                        </span>
                      )}
                    </div>

                    {/* Created at */}
                    <div className="col-start-3 row-start-3 justify-self-end text-right lg:col-auto lg:row-auto lg:text-left">
                      <p className="whitespace-nowrap tabular-nums text-[11px] leading-tight text-content-muted">
                        {created.date}
                      </p>
                      <p className="whitespace-nowrap tabular-nums text-[10px] leading-tight text-content-subtle">
                        {created.time}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {Boolean(error) && offset > 0 && (
        <button
          type="button"
          onClick={handlePrevPage}
          className={`inline-flex min-h-[44px] items-center gap-1 rounded-[6px] border border-edge-subtle bg-surface px-3 text-sm font-semibold text-content ${FOCUS_RING}`}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Trang trước
        </button>
      )}

      {/* Pagination - hidden when there is nothing to page through */}
      {!isLoading && !error && canPaginate && (
        <nav
          aria-label="Phân trang danh sách phiếu"
          className="flex flex-col gap-3 rounded-[8px] border border-edge-subtle bg-surface px-4 py-3 text-xs text-content-muted sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="leading-relaxed">
            {tickets.length > 0 ? (
              <>
                Hiển thị{' '}
                <span className="font-semibold text-content">
                  {offset + 1}–{offset + tickets.length}
                </span>{' '}
                phiếu · Trang{' '}
                <span className="font-semibold text-content">{pageParam}</span>
              </>
            ) : (
              <>
                Trang <span className="font-semibold text-content">{pageParam}</span> · Không
                có phiếu nào
              </>
            )}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrevPage}
              disabled={isFirstPage || isLoading}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-[6px] border px-3 text-xs font-semibold transition-all sm:min-h-[36px] ${FOCUS_RING} ${
                isFirstPage || isLoading
                  ? 'cursor-not-allowed border-edge-subtle bg-surface-warm text-content-subtle'
                  : 'border-edge-subtle bg-surface text-content hover:bg-surface-muted '
              }`}
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Trang trước</span>
            </button>

            <button
              type="button"
              onClick={handleNextPage}
              disabled={isLastPage || isLoading}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-[6px] border px-3 text-xs font-semibold transition-all sm:min-h-[36px] ${FOCUS_RING} ${
                isLastPage || isLoading
                  ? 'cursor-not-allowed border-edge-subtle bg-surface-warm text-content-subtle'
                  : 'border-edge-subtle bg-surface text-content hover:bg-surface-muted '
              }`}
            >
              <span>Trang sau</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
};
