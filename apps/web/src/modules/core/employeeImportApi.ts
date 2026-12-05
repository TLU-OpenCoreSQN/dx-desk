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

import { requestResponse } from '../../services/api';

export type ImportStatus = 'pending' | 'success' | 'partial' | 'failed' | 'skipped' | 'unknown';
export interface ImportStep {
  name: 'account' | 'department' | 'role' | 'teams' | 'invitation';
  status: 'pending' | 'running' | 'success' | 'skipped' | 'failed' | 'unknown';
  message: string;
}
export interface EmployeeRow {
  line: number; username: string; fullName: string; email: string; role: string; teams: string[]; department: string;
  errors: string[]; warnings: string[]; action: 'create' | 'update' | 'skip' | 'error';
  status: ImportStatus; steps: ImportStep[]; userId?: string;
}
export interface EmployeeImportJob {
  id: string; file_name: string; state: 'validating' | 'ready' | 'running' | 'completed' | 'interrupted';
  created_at: string; updated_at: string; message?: string; rows: EmployeeRow[];
  summary: Record<ImportStatus | 'total', number>;
}
export interface EmployeeRecord {
  id: string; username: string; fullName: string; email: string; department: string; role: string;
  teams: { id: string; name: string }[]; enabled: boolean;
}
export interface EmployeeDirectory { data: EmployeeRecord[]; teams: { id: string; name: string; active: boolean }[]; }
export type ImportHistoryItem = Omit<EmployeeImportJob, 'rows'>;
export const STATUS_LABELS: Record<ImportStatus | 'running', string> = {
  pending: 'Chưa thực hiện', running: 'Đang thực hiện', success: 'Thành công', partial: 'Thành công một phần',
  failed: 'Thất bại', skipped: 'Bỏ qua', unknown: 'Chưa xác định',
};
export const ACTION_LABELS = { create: 'Tạo mới', update: 'Bổ sung', skip: 'Đã có, bỏ qua', error: 'Dữ liệu lỗi' };
export const STEP_LABELS: Record<ImportStep['name'], string> = {
  account: 'Tài khoản', department: 'Đơn vị', role: 'Vai trò', teams: 'Nhóm xử lý', invitation: 'Email kích hoạt',
};
export async function previewEmployees(file_name: string, csv: string): Promise<EmployeeImportJob> {
  return (await requestResponse('/employee-imports/preview', { method: 'POST', body: JSON.stringify({ file_name, csv }) })).json();
}
export async function confirmEmployees(id: string, skip_invalid: boolean): Promise<EmployeeImportJob> {
  return (await requestResponse(`/employee-imports/${encodeURIComponent(id)}/confirm`, { method: 'POST', body: JSON.stringify({ skip_invalid }) })).json();
}
export async function getEmployeeImport(id: string, signal?: AbortSignal): Promise<EmployeeImportJob> {
  return (await requestResponse(`/employee-imports/${encodeURIComponent(id)}`, { signal })).json();
}
export async function listEmployeeImports(): Promise<{ data: ImportHistoryItem[] }> {
  return (await requestResponse('/employee-imports', {})).json();
}
export async function listEmployees(search = ''): Promise<EmployeeDirectory> {
  return (await requestResponse(`/employee-imports/employees?search=${encodeURIComponent(search)}`, {})).json();
}
export async function getEmployee(id: string): Promise<EmployeeRecord> {
  return (await requestResponse(`/employee-imports/employees/${encodeURIComponent(id)}`, {})).json();
}
export type EmployeeUpdate = Omit<EmployeeRecord, 'id' | 'username' | 'teams'> & { teams: string[] };
export async function updateEmployee(id: string, body: EmployeeUpdate): Promise<EmployeeRecord> {
  return (await requestResponse(`/employee-imports/employees/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) })).json();
}
export async function disableEmployee(id: string): Promise<EmployeeRecord> {
  return (await requestResponse(`/employee-imports/employees/${encodeURIComponent(id)}`, { method: 'DELETE' })).json();
}
export async function setTemporaryPassword(id: string, password?: string): Promise<{ password: string }> {
  return (await requestResponse(`/employee-imports/employees/${encodeURIComponent(id)}/temporary-password`, { method: 'POST', body: JSON.stringify(password ? { password } : {}) })).json();
}
export const TEMPLATE = 'tai_khoan,ho_ten,email,vai_tro,nhom_xu_ly,don_vi\r\nnv.mau,Nguyễn Văn Mẫu,nv.mau@example.invalid,Employee,,phong-hanh-chinh\r\n';

export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  // Quoting alone does not prevent formulas when a report is opened in Excel.
  if (/^[\s\uFEFF]*[=+@-]/u.test(text) || /^[\t\r\n]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function reportCsv(job: EmployeeImportJob): string {
  const rows = [['dong', 'tai_khoan', 'ho_ten', 'email', 'vai_tro', 'don_vi', 'nhom_xu_ly', 'hanh_dong', 'ket_qua', 'id_tai_khoan', 'loi', 'canh_bao', 'chi_tiet_cac_buoc'],
    ...job.rows.map(row => [row.line, row.username, row.fullName, row.email, row.role, row.department, row.teams.join('; '),
      ACTION_LABELS[row.action], STATUS_LABELS[row.status], row.userId, row.errors.join('; '), row.warnings.join('; '),
      row.steps.map(s => `${STEP_LABELS[s.name]}: ${STATUS_LABELS[s.status]} - ${s.message}`).join('\n')])];
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
export function downloadCsv(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = name;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function readEmployeeFile(file: File): Promise<string> {
  if (!/\.csv$/i.test(file.name)) throw new Error('Chỉ hỗ trợ tệp CSV UTF-8 (.csv).');
  if (file.size > 1024 * 1024) throw new Error('Tệp CSV tối đa 1 MiB.');
  if (!file.size) throw new Error('Tệp CSV rỗng.');
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error('Không đọc được tệp. Vui lòng chọn lại.'));
    reader.readAsArrayBuffer(file);
  });
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error('Tệp không phải UTF-8. Trong Excel, hãy lưu dạng CSV UTF-8.'); }
}
