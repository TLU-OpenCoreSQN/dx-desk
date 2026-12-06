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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { EmployeeImportPage, ImportResultModal } from '../modules/core/pages/EmployeeImportPage';
import * as api from '../modules/core/employeeImportApi';
import type { EmployeeImportJob, EmployeeRow } from '../modules/core/employeeImportApi';

const auth = vi.hoisted(() => ({ profile: { employee_import_enabled: true }, roles: [] as string[] }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../modules/core/employeeImportApi', async importOriginal => ({
  ...await importOriginal<typeof api>(), previewEmployees: vi.fn(), confirmEmployees: vi.fn(), getEmployeeImport: vi.fn(), listEmployeeImports: vi.fn(),
  listEmployees: vi.fn(), setTemporaryPassword: vi.fn(), disableEmployee: vi.fn(),
}));
const row = (status: EmployeeRow['status'], line: number): EmployeeRow => ({
  line, username: `nv.${line}`, fullName: `Nhân viên ${line}`, email: `nv${line}@example.com`, role: 'Employee', department: 'phong-it', teams: [],
  errors: status === 'failed' ? ['Email không hợp lệ'] : status === 'partial' ? ['Không gửi được email kích hoạt'] : [], warnings: [], action: status === 'failed' ? 'error' : 'create', status,
  steps: [{ name: 'account', status: status === 'success' || status === 'partial' ? 'success' : 'skipped', message: 'Kết quả tạo tài khoản' },
    { name: 'invitation', status: status === 'partial' ? 'failed' : 'skipped', message: status === 'partial' ? 'SMTP chưa sẵn sàng' : 'Không gửi email' }],
});
const result: EmployeeImportJob = {
  id: '11111111-1111-4111-8111-111111111111', file_name: 'nhan-vien.csv', state: 'completed', created_at: '2026-12-04T12:00:00Z', updated_at: '2026-12-04T12:00:00Z',
  rows: [row('success', 2), row('partial', 3), row('failed', 4), row('skipped', 5), row('unknown', 6)],
  summary: { total: 5, success: 1, partial: 1, failed: 1, skipped: 1, unknown: 1, pending: 0 },
};
const preview: EmployeeImportJob = { ...result, state: 'ready', rows: [row('pending', 2), row('failed', 4)], summary: { total: 2, success: 0, partial: 0, failed: 1, skipped: 0, unknown: 0, pending: 1 } };
beforeEach(() => {
  vi.clearAllMocks(); auth.profile.employee_import_enabled = true; auth.roles = [];
  vi.mocked(api.listEmployeeImports).mockResolvedValue({ data: [] });
  vi.mocked(api.getEmployeeImport).mockResolvedValue(result);
});
afterEach(cleanup);

describe('Employee import results', () => {
  it('shows every person, detailed partial failure, filters and searches without losing full export', async () => {
    const user = userEvent.setup();
    render(<ImportResultModal job={result} open onClose={() => {}} />);
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getAllByRole('article')).toHaveLength(5);
    expect(dialog.getByText('SMTP chưa sẵn sàng', { exact: false })).toBeInTheDocument();
    await user.selectOptions(dialog.getByLabelText('Lọc kết quả'), 'partial');
    expect(dialog.getAllByRole('article')).toHaveLength(1);
    expect(dialog.getByRole('article')).toHaveAccessibleName('Dòng 3: nv.3');
    expect(api.reportCsv(result)).toContain('nv.2'); expect(api.reportCsv(result)).toContain('nv.6');
    await user.selectOptions(dialog.getByLabelText('Lọc kết quả'), 'all');
    await user.type(dialog.getByLabelText('Tìm nhân viên'), 'nv4@example.com');
    expect(dialog.getAllByRole('article')).toHaveLength(1);
    expect(dialog.getByText('Email không hợp lệ')).toBeInTheDocument();
  });
  it('neutralizes spreadsheet formulas in every report cell and escapes quotes/newlines', () => {
    const job = structuredClone(result); job.rows[0].fullName = '=HYPERLINK("bad")'; job.rows[0].email = '\t+formula';
    const csv = api.reportCsv(job);
    expect(csv).toContain('"\'=HYPERLINK(""bad"")"'); expect(csv).toContain('"\'\t+formula"');
    expect(api.csvCell('  @SUM(A1)')).toBe('"\'  @SUM(A1)"');
    expect(csv).toContain('Không gửi được email kích hoạt');
  });
  it('uploads, requires explicit skip-invalid consent, confirms once and automatically opens/reopens report', async () => {
    const user = userEvent.setup();
    vi.mocked(api.previewEmployees).mockResolvedValue({ ...preview, state: 'validating' });
    vi.mocked(api.getEmployeeImport).mockResolvedValue(preview);
    vi.mocked(api.confirmEmployees).mockImplementation(async () => { vi.mocked(api.getEmployeeImport).mockResolvedValue(result); return { ...preview, state: 'running' }; });
    render(<MemoryRouter initialEntries={['/nhap-nhan-vien']}><EmployeeImportPage /></MemoryRouter>);
    await user.upload(screen.getByLabelText('File CSV'), new File([api.TEMPLATE], 'nhan-vien.csv', { type: 'text/csv' }));
    await user.click(screen.getByRole('button', { name: 'Kiểm tra và xem trước' }));
    const confirm = await screen.findByRole('button', { name: /Xác nhận nhập 1 nhân viên/ });
    expect(confirm).toBeDisabled();
    await user.click(screen.getByRole('checkbox'));
    await user.click(confirm);
    await screen.findByRole('dialog');
    expect(api.confirmEmployees).toHaveBeenCalledTimes(1);
    expect(api.confirmEmployees).toHaveBeenCalledWith(result.id, true);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Đóng kết quả' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xem kết quả chi tiết' }));
    expect(within(screen.getByRole('dialog')).getAllByRole('article')).toHaveLength(5);
  });
  it('can recover by URL after a network failure without submitting the import again', async () => {
    const user = userEvent.setup();
    vi.mocked(api.getEmployeeImport).mockRejectedValueOnce(new Error('Mất mạng')).mockResolvedValue(result);
    render(<MemoryRouter initialEntries={[`/nhap-nhan-vien?lan-nhap=${result.id}`]}><EmployeeImportPage /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Lần nhập có thể vẫn đang xử lý');
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument(), { timeout: 4000 });
    expect(api.confirmEmployees).not.toHaveBeenCalled(); expect(api.previewEmployees).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Đóng kết quả' }));
  });
  it('blocks unsupported/oversize files and denies UI access without explicit capability', async () => {
    await expect(api.readEmployeeFile(new File(['abc'], 'a.xlsx'))).rejects.toThrow('CSV');
    await expect(api.readEmployeeFile(new File(['a'.repeat(1024 * 1024 + 1)], 'a.csv'))).rejects.toThrow('1 MiB');
    auth.profile.employee_import_enabled = false;
    render(<MemoryRouter><EmployeeImportPage /></MemoryRouter>);
    expect(screen.getByText(/Chỉ kỹ thuật viên, quản lý/)).toBeInTheDocument();
    expect(api.listEmployeeImports).not.toHaveBeenCalled();
  });
  it('does not submit a double click twice while preview is in flight', async () => {
    vi.mocked(api.previewEmployees).mockImplementation(() => new Promise(() => {}));
    render(<MemoryRouter><EmployeeImportPage /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('File CSV'), { target: { files: [new File([api.TEMPLATE], 'a.csv')] } });
    const button = screen.getByRole('button', { name: 'Kiểm tra và xem trước' });
    fireEvent.click(button); fireEvent.click(button);
    await waitFor(() => expect(api.previewEmployees).toHaveBeenCalledTimes(1));
    expect(button).toBeDisabled();
  });

  it('resets a password through an in-app dialog and shows the default password once confirmed', async () => {
    const user = userEvent.setup(); auth.roles = ['Manager'];
    const employee = { id: 'u1', username: 'nv.thu1', fullName: 'Van Thu', email: 'nv.thu1@example.com', department: 'phong-it', role: 'Employee', teams: [], enabled: true };
    vi.mocked(api.listEmployees).mockResolvedValue({ data: [employee], teams: [] });
    vi.mocked(api.setTemporaryPassword).mockResolvedValue({ password: 'DXDesk@2026!' });
    render(<MemoryRouter><EmployeeImportPage /></MemoryRouter>);
    await user.click(await screen.findByRole('button', { name: 'Đặt lại mật khẩu cho nv.thu1' }));
    const confirm = within(await screen.findByRole('dialog', { name: /Đặt lại mật khẩu/ }));
    expect(confirm.getByText('nv.thu1@example.com')).toBeInTheDocument();
    expect(api.setTemporaryPassword).not.toHaveBeenCalled();
    await user.click(confirm.getByRole('button', { name: 'Đặt lại mật khẩu' }));
    expect(await screen.findByLabelText('Mật khẩu mặc định')).toHaveTextContent('DXDesk@2026!');
    expect(api.setTemporaryPassword).toHaveBeenCalledWith('u1');
  });
  it('asks for confirmation before disabling and does nothing when cancelled', async () => {
    const user = userEvent.setup(); auth.roles = ['Manager'];
    const employee = { id: 'u2', username: 'nv.b', fullName: 'B', email: 'b@example.com', department: 'x', role: 'Employee', teams: [], enabled: true };
    vi.mocked(api.listEmployees).mockResolvedValue({ data: [employee], teams: [] });
    render(<MemoryRouter><EmployeeImportPage /></MemoryRouter>);
    await user.click(await screen.findByRole('button', { name: 'Vô hiệu hóa nv.b' }));
    await user.click(within(await screen.findByRole('dialog', { name: /Vô hiệu hóa tài khoản/ })).getByRole('button', { name: 'Hủy' }));
    expect(api.disableEmployee).not.toHaveBeenCalled();
  });
});
