// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Số liệu tổng hợp theo bộ lọc cho trang Báo cáo vận hành: cùng thanh bộ lọc với các màn danh sách,
// chỉ trả số đếm (không có thông tin cá nhân). Bảng Metabase bên dưới vẫn hiển thị toàn bộ số liệu.
import { useEffect, useMemo, useState } from 'react';
import { AnalyticsOverview, getAnalyticsOverview, getCategories, getTeams } from '../../../services/api';
import { ErrorMessage } from '../../../components/common/ErrorMessage';
import { Skeleton } from '../../../components/common/Skeleton';
import { FilterBar, FilterField, PRIORITY_FILTER_OPTIONS, TICKET_STATUS_FILTER_OPTIONS, withAll } from '../../../components/common/FilterBar';
import { useUrlFilters } from '../../../lib/useUrlFilters';

const STATUS_LABEL = Object.fromEntries(TICKET_STATUS_FILTER_OPTIONS.map(option => [option.value, option.label]));
const PRIORITY_LABEL = Object.fromEntries(PRIORITY_FILTER_OPTIONS.map(option => [option.value, option.label]));
const KEYS = ['from', 'to', 'category', 'team', 'priority', 'status'] as const;

function Tile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'danger' | 'warning' }) {
  const color = tone === 'danger' ? 'text-status-danger' : tone === 'warning' ? 'text-status-warning' : 'text-content';
  return (
    <div className="rounded-lg border border-edge bg-surface p-3">
      <p className="text-xs font-medium text-content-muted">{label}</p>
      <p data-numeric className={`mt-1 text-2xl font-semibold ${color}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-content-muted">{hint}</p>}
    </div>
  );
}

function Breakdown({ title, rows, label }: { title: string; rows: { key: string; count: number }[]; label?: (key: string) => string }) {
  const max = Math.max(1, ...rows.map(row => row.count));
  return (
    <section aria-label={title} className="rounded-lg border border-edge bg-surface p-3">
      <h3 className="text-sm font-semibold text-content">{title}</h3>
      {rows.length === 0 ? <p className="mt-2 text-sm text-content-muted">Không có dữ liệu.</p> : (
        <ul className="mt-2 space-y-1.5">
          {rows.map(row => (
            <li key={row.key} className="text-[0.8125rem]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-content">{label ? label(row.key) : row.key}</span>
                <span data-numeric className="font-semibold tabular-nums text-content">{row.count}</span>
              </div>
              <div className="mt-0.5 h-1.5 rounded-full bg-surface-muted" aria-hidden="true">
                <div className="h-1.5 rounded-full bg-primary" style={{ width: `${Math.max(3, (row.count / max) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AnalyticsOverviewPanel() {
  const { values, set, reset } = useUrlFilters(KEYS, []);
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<{ value: string; label: string }[]>([]);
  const [teams, setTeams] = useState<{ value: string; label: string }[]>([]);
  const key = KEYS.map(name => values[name]).join('|');

  useEffect(() => {
    let alive = true;
    getCategories().then(r => { if (alive) setCategories((r.data ?? []).map(c => ({ value: c.id, label: c.name })).sort((a, b) => a.label.localeCompare(b.label, 'vi'))); }).catch(() => undefined);
    getTeams().then(r => { if (alive) setTeams(r.data.filter(t => t.active).map(t => ({ value: t.id, label: t.name }))); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(null);
    getAnalyticsOverview({ created_from: values.from, created_to: values.to, category_id: values.category, team_id: values.team, priority: values.priority, status: values.status }, controller.signal)
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(err => { if (!controller.signal.aborted) setError(err); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const fields = useMemo<FilterField[]>(() => [
    { key: 'from', kind: 'date', label: 'Tạo từ ngày' },
    { key: 'to', kind: 'date', label: 'Tạo đến ngày' },
    { key: 'category', kind: 'select', label: 'Danh mục', options: withAll('Tất cả danh mục', categories) },
    { key: 'team', kind: 'select', label: 'Nhóm xử lý', options: withAll('Tất cả nhóm', teams) },
    { key: 'priority', kind: 'select', label: 'Mức ưu tiên', options: withAll('Tất cả mức', PRIORITY_FILTER_OPTIONS) },
    { key: 'status', kind: 'select', label: 'Trạng thái', options: withAll('Tất cả trạng thái', TICKET_STATUS_FILTER_OPTIONS) },
  ], [categories, teams]);

  const totals = data?.totals;
  return (
    <section aria-label="Số liệu theo bộ lọc" className="space-y-3">
      <FilterBar ariaLabel="Bộ lọc báo cáo vận hành" title="Bộ lọc số liệu" fields={fields} values={values} onChange={set} onReset={() => reset()}
        summary={totals ? `${totals.total} phiếu${Object.values(values).some(Boolean) ? ' khớp bộ lọc' : ''}` : undefined} />
      {error != null ? <ErrorMessage error={error} title="Không tải được số liệu theo bộ lọc" /> : loading && !data ? (
        <div role="status" className="grid grid-cols-2 gap-3 lg:grid-cols-4"><span className="sr-only">Đang tải số liệu…</span>
          {[0, 1, 2, 3].map(item => <Skeleton key={item} decorative className="h-20" />)}</div>
      ) : data && totals ? (
        <div className={`space-y-3 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
            <Tile label="Tổng số phiếu" value={String(totals.total)} />
            <Tile label="Đang mở" value={String(totals.open)} />
            <Tile label="Đã giải quyết / đóng" value={String(totals.resolved)} />
            <Tile label="Đã hủy" value={String(totals.cancelled)} />
            <Tile label="Quá hạn SLA" value={String(totals.breached)} tone={totals.breached > 0 ? 'danger' : undefined} />
            <Tile label="Sắp quá hạn" value={String(totals.at_risk)} tone={totals.at_risk > 0 ? 'warning' : undefined} />
            <Tile label="Giờ xử lý trung bình" value={totals.avg_resolution_hours === null ? '—' : String(totals.avg_resolution_hours).replace('.', ',')} hint="từ lúc tạo đến khi giải quyết" />
            <Tile label="Đề nghị thiết bị" value={String(data.devices.total)} hint={`${data.devices.pending} chờ duyệt · ${data.devices.approved} đã duyệt`} />
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Breakdown title="Theo trạng thái" rows={data.by_status} label={item => STATUS_LABEL[item] ?? item} />
            <Breakdown title="Theo mức ưu tiên" rows={data.by_priority} label={item => PRIORITY_LABEL[item] ?? item} />
            <Breakdown title="Theo danh mục" rows={data.by_category} />
            <Breakdown title="Theo nhóm xử lý" rows={data.by_team} />
          </div>
          <p className="text-xs text-content-muted">Cập nhật lúc {new Date(data.generated_at).toLocaleTimeString('vi-VN')}. Số đề nghị thiết bị chỉ lọc theo khoảng ngày.</p>
        </div>
      ) : null}
    </section>
  );
}
