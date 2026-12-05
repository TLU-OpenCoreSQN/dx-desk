// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Thanh bộ lọc dùng chung cho mọi màn danh sách (Danh sách phiếu, Bảng việc, Phê duyệt, Nhập nhân viên, Báo cáo):
// cùng một bố cục — tiêu đề kèm số bộ lọc đang bật, lưới ô lọc có nhãn, các thẻ "đang lọc" bỏ được từng cái,
// và nút "Xóa bộ lọc". Mỗi cột của danh sách có một ô lọc tương ứng.
import { ReactNode, useEffect, useState } from 'react';
import { ChevronDown, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from './Button';
import { fieldClass } from './FormField';

export interface FilterOption { value: string; label: string }
export interface FilterField {
  key: string;
  label: string;
  kind: 'search' | 'select' | 'date';
  /** Nhãn đọc cho trình đọc màn hình; mặc định dùng `label`. */
  ariaLabel?: string;
  placeholder?: string;
  options?: FilterOption[];
  /** Ô sắp xếp: không tính vào số bộ lọc đang bật và không hiện thẻ. */
  sort?: boolean;
  /** Giá trị coi là "không lọc" ngoài chuỗi rỗng và "all". */
  neutral?: string;
}

const isNeutral = (field: FilterField, value: string | undefined) =>
  value === undefined || value === '' || value === 'all' || value === field.neutral;

/** Số bộ lọc đang bật (không tính ô sắp xếp). */
export function activeFilterCount(fields: FilterField[], values: Record<string, string>): number {
  return fields.filter(field => !field.sort && !isNeutral(field, values[field.key])).length;
}

function SearchInput({ field, value, onChange, disabled }: { field: FilterField; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const [local, setLocal] = useState(value);
  useEffect(() => { setLocal(value); }, [value]);
  return (
    <span className="relative block">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted" aria-hidden="true" />
      <input id={`filter-${field.key}`} type="search" value={local} disabled={disabled} aria-label={field.ariaLabel ?? field.label}
        placeholder={field.placeholder ?? 'Nhập từ khóa…'} className={`${fieldClass(false)} pl-9`}
        onChange={event => { setLocal(event.target.value); onChange(event.target.value); }} />
    </span>
  );
}

export interface FilterBarProps {
  fields: FilterField[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onReset: () => void;
  ariaLabel?: string;
  title?: string;
  /** Dòng tóm tắt kết quả (ví dụ "12 phiếu khớp bộ lọc"), hiện ở góc phải tiêu đề. */
  summary?: ReactNode;
  /** Nút phụ ở góc phải tiêu đề (làm mới…). */
  actions?: ReactNode;
  disabled?: boolean;
  /** Mở sẵn thẻ lọc; mặc định đóng, bấm vào tiêu đề để mở. */
  defaultOpen?: boolean;
}

export function FilterBar({ fields, values, onChange, onReset, ariaLabel = 'Bộ lọc', title = 'Bộ lọc', summary, actions, disabled, defaultOpen = false }: FilterBarProps) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = `filter-panel-${ariaLabel.replace(/\s+/g, '-')}`;
  const active = activeFilterCount(fields, values);
  const chips = fields.filter(field => !field.sort && !isNeutral(field, values[field.key]));
  const display = (field: FilterField) => {
    const value = values[field.key] ?? '';
    if (field.kind === 'select') return field.options?.find(option => option.value === value)?.label ?? value;
    if (field.kind === 'date') return value.split('-').reverse().join('/');
    return `“${value}”`;
  };
  return (
    <section aria-label={ariaLabel} className="rounded-lg border border-edge bg-surface">
      <div className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 ${open ? 'border-b border-edge-subtle' : ''}`}>
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(value => !value)}
          className="flex min-h-9 flex-1 items-center gap-2 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          <SlidersHorizontal className="h-4 w-4 text-content-muted" aria-hidden="true" />
          <span className="text-sm font-semibold text-content">{title}</span>
          {active > 0 && <span data-numeric aria-label={`${active} bộ lọc đang bật`} className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold leading-5 text-white">{active}</span>}
          <span className="text-xs text-content-muted">{open ? 'Thu gọn' : 'Bấm để mở bộ lọc'}</span>
          <ChevronDown className={`h-4 w-4 text-content-muted transition-transform duration-150 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        <div className="flex flex-wrap items-center gap-2">
          {summary && <p aria-live="polite" className="text-[0.8125rem] text-content-muted">{summary}</p>}
          {actions}
          {active > 0 && <Button variant="ghost" size="sm" onClick={onReset} leftIcon={<RotateCcw className="h-3.5 w-3.5" />}>Bỏ lọc</Button>}
        </div>
      </div>
      <div id={panelId} hidden={!open} className="grid gap-x-3 gap-y-2.5 p-3 sm:grid-cols-2 lg:grid-cols-4">
        {fields.map(field => (
          <div key={field.key} className={field.kind === 'search' ? 'sm:col-span-2' : undefined}>
            <label htmlFor={`filter-${field.key}`} className="mb-1 block text-xs font-medium text-content-muted">{field.label}</label>
            {field.kind === 'search' ? (
              <SearchInput field={field} value={values[field.key] ?? ''} disabled={disabled} onChange={value => onChange(field.key, value)} />
            ) : field.kind === 'date' ? (
              <input id={`filter-${field.key}`} type="date" value={values[field.key] ?? ''} disabled={disabled} aria-label={field.ariaLabel ?? field.label}
                className={`${fieldClass(false)} block`} onChange={event => onChange(field.key, event.target.value)} />
            ) : (
              <select id={`filter-${field.key}`} value={values[field.key] ?? ''} disabled={disabled} aria-label={field.ariaLabel ?? field.label} title={field.label}
                className={`${fieldClass(false)} block`} onChange={event => onChange(field.key, event.target.value)}>
                {field.options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            )}
          </div>
        ))}
      </div>
      {chips.length > 0 && (
        <ul aria-label="Bộ lọc đang áp dụng" className="flex flex-wrap items-center gap-1.5 border-t border-edge-subtle px-3 py-2">
          {chips.map(field => (
            <li key={field.key} className="inline-flex items-center gap-1 rounded-full border border-primary-border bg-primary-tint py-0.5 pl-2.5 pr-1 text-xs text-primary-text">
              <span className="font-medium">{field.label}:</span> <span>{display(field)}</span>
              <button type="button" aria-label={`Bỏ lọc ${field.label}`} disabled={disabled} onClick={() => onChange(field.key, '')}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-surface focus-visible:outline-2 focus-visible:outline-primary">
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export const ALL = { value: '', label: 'Tất cả' };
export const withAll = (label: string, options: FilterOption[]): FilterOption[] => [{ value: '', label }, ...options];

export const PRIORITY_FILTER_OPTIONS: FilterOption[] = [
  { value: 'low', label: 'Thấp' }, { value: 'normal', label: 'Bình thường' }, { value: 'high', label: 'Cao' }, { value: 'critical', label: 'Khẩn cấp' },
];
export const TICKET_STATUS_FILTER_OPTIONS: FilterOption[] = [
  { value: 'new', label: 'Mới' }, { value: 'triaged', label: 'Đã phân loại' }, { value: 'assigned', label: 'Đã phân công' },
  { value: 'in_progress', label: 'Đang xử lý' }, { value: 'waiting_user', label: 'Chờ người dùng' }, { value: 'pending_approval', label: 'Chờ phê duyệt' },
  { value: 'resolved', label: 'Đã giải quyết' }, { value: 'closed', label: 'Đã đóng' }, { value: 'cancelled', label: 'Đã hủy' },
];
export const DEVICE_STATUS_FILTER_OPTIONS: FilterOption[] = [
  { value: 'pending', label: 'Chờ duyệt' }, { value: 'approved', label: 'Đã duyệt' }, { value: 'rejected', label: 'Đã từ chối' },
  { value: 'preparing', label: 'IT đang chuẩn bị' }, { value: 'handed_over', label: 'Đã bàn giao' },
];
export const DEVICE_TYPE_FILTER_OPTIONS: FilterOption[] = [
  { value: 'laptop', label: 'Laptop' }, { value: 'monitor', label: 'Màn hình' }, { value: 'keyboard', label: 'Bàn phím' },
  { value: 'mouse', label: 'Chuột' }, { value: 'other', label: 'Thiết bị khác' },
];
export const SLA_FILTER_OPTIONS: FilterOption[] = [
  { value: 'breached', label: 'Đã quá hạn SLA' }, { value: 'at_risk', label: 'Sắp quá hạn SLA' },
];
