// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { activeFilterCount, FilterBar, FilterField, withAll } from '../components/common/FilterBar';

const fields: FilterField[] = [
  { key: 'q', kind: 'search', label: 'Tìm kiếm', ariaLabel: 'Tìm phiếu', placeholder: 'Từ khóa…' },
  { key: 'status', kind: 'select', label: 'Trạng thái', options: withAll('Tất cả trạng thái', [{ value: 'new', label: 'Mới' }, { value: 'closed', label: 'Đã đóng' }]) },
  { key: 'from', kind: 'date', label: 'Từ ngày' },
  { key: 'sort', kind: 'select', label: 'Sắp xếp', sort: true, options: [{ value: 'newest', label: 'Mới nhất' }, { value: 'sla', label: 'Hạn SLA' }] },
];

describe('FilterBar', () => {
  it('counts only active filters and ignores sort fields', () => {
    expect(activeFilterCount(fields, { q: '', status: '', from: '', sort: 'sla' })).toBe(0);
    expect(activeFilterCount(fields, { q: 'vpn', status: 'new', from: '2026-12-01', sort: 'sla' })).toBe(3);
  });

  it('shows a label for every field, the active count, chips and a reset button', () => {
    const onChange = vi.fn(), onReset = vi.fn();
    render(<FilterBar fields={fields} values={{ q: 'vpn', status: 'new', from: '2026-12-01', sort: 'newest' }} onChange={onChange} onReset={onReset} summary="3 phiếu" />);
    for (const label of ['Tìm kiếm', 'Trạng thái', 'Từ ngày', 'Sắp xếp']) expect(screen.getByText(label, { selector: 'label' })).toBeInTheDocument();
    expect(screen.getByLabelText('3 bộ lọc đang bật')).toHaveTextContent('3');
    expect(screen.getByText('3 phiếu')).toBeInTheDocument();
    const chips = within(screen.getByRole('list', { name: 'Bộ lọc đang áp dụng' }));
    expect(chips.getByText('Mới')).toBeInTheDocument();
    expect(chips.getByText('01/12/2026')).toBeInTheDocument();
    expect(chips.queryByText('Sắp xếp:')).not.toBeInTheDocument();
    fireEvent.click(chips.getByRole('button', { name: 'Bỏ lọc Trạng thái' }));
    expect(onChange).toHaveBeenCalledWith('status', '');
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ lọc' }));
    expect(onReset).toHaveBeenCalled();
  });

  it('starts collapsed and opens when the title is pressed', () => {
    render(<FilterBar fields={fields} values={{ q: '', status: '', from: '', sort: 'newest' }} onChange={vi.fn()} onReset={vi.fn()} />);
    const toggle = screen.getByRole('button', { name: /Bộ lọc/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('combobox', { name: 'Trạng thái' })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('combobox', { name: 'Trạng thái' })).toBeInTheDocument();
  });

  it('hides the reset button and chips when nothing is filtered, and reports changes per field', () => {
    const onChange = vi.fn();
    render(<FilterBar fields={fields} values={{ q: '', status: '', from: '', sort: 'newest' }} onChange={onChange} onReset={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Bỏ lọc' })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Bộ lọc đang áp dụng' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tìm phiếu'), { target: { value: 'abc' } });
    expect(onChange).toHaveBeenLastCalledWith('q', 'abc');
    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'closed' } });
    expect(onChange).toHaveBeenLastCalledWith('status', 'closed');
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-05' } });
    expect(onChange).toHaveBeenLastCalledWith('from', '2026-12-05');
    fireEvent.change(screen.getByLabelText('Sắp xếp'), { target: { value: 'sla' } });
    expect(onChange).toHaveBeenLastCalledWith('sort', 'sla');
  });
});
