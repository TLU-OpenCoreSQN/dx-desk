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

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, FileUp, RefreshCw, Users, Eye, Pencil, Ban, KeyRound } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { AccessNotice } from '../../../components/common/AccessNotice';
import { Button } from '../../../components/common/Button';
import { Modal } from '../../../components/common/Modal';
import { fieldClass } from '../../../components/common/FormField';
import { FilterBar, FilterField, withAll } from '../../../components/common/FilterBar';
import {
  ACTION_LABELS, STATUS_LABELS, STEP_LABELS, TEMPLATE, confirmEmployees, downloadCsv, getEmployeeImport,
  listEmployeeImports, listEmployees, previewEmployees, readEmployeeFile, reportCsv, updateEmployee, disableEmployee, setTemporaryPassword,
  type EmployeeDirectory, type EmployeeImportJob, type EmployeeRecord, type EmployeeRow, type ImportHistoryItem, type ImportStatus,
} from '../employeeImportApi';

const TERMINAL = new Set(['completed', 'interrupted']);
const JOB_LABELS = { validating: 'Đang kiểm tra', ready: 'Chờ xác nhận', running: 'Đang nhập', completed: 'Đã xử lý', interrupted: 'Bị gián đoạn' };
const tone = (status: string) => status === 'success' ? 'text-status-success' : status === 'failed' ? 'text-status-danger' : ['partial', 'unknown'].includes(status) ? 'text-status-warning' : 'text-content-muted';
const errorText = (e: unknown) => e instanceof Error ? e.message : 'Không thể thực hiện yêu cầu. Vui lòng thử lại.';

function PersonResult({ row, preview = false }: { row: EmployeeRow; preview?: boolean }) {
  return <article className="rounded-lg border border-edge bg-surface p-4" aria-label={`Dòng ${row.line}: ${row.username || 'thiếu tài khoản'}`}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0 break-words"><h3 className="font-semibold">{row.fullName || '(Chưa có họ tên)'}</h3>
        <p className="text-sm text-content-muted">Dòng {row.line} · {row.username || '(Thiếu tài khoản)'} · {row.email || '(Thiếu email)'}</p></div>
      <span className={`text-sm font-semibold ${tone(row.status)}`}>{preview ? ACTION_LABELS[row.action] : STATUS_LABELS[row.status]}</span>
    </div>
    <p className="mt-2 break-words text-xs text-content-muted">Vai trò: {row.role || '—'} · Đơn vị: {row.department || '—'} · Nhóm: {row.teams.join('; ') || '—'}</p>
    {!preview && <p className="mt-1 text-xs text-content-muted">Thao tác: {ACTION_LABELS[row.action]}{row.userId && <> · ID: <span className="break-all font-mono">{row.userId}</span></>}</p>}
    {row.errors.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-status-danger">{row.errors.map((error, i) => <li key={i}>{error}</li>)}</ul>}
    {row.warnings.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-status-warning">{row.warnings.map((warning, i) => <li key={i}>Lưu ý: {warning}</li>)}</ul>}
    {row.steps.length > 0 && <dl className="mt-3 space-y-2 border-t border-edge pt-3 text-xs">{row.steps.map(step => <div key={step.name} className="grid gap-1 sm:grid-cols-[9rem_1fr]">
      <dt className="font-semibold">{STEP_LABELS[step.name]}</dt><dd className="min-w-0 break-words"><span className={tone(step.status)}>{STATUS_LABELS[step.status]}</span> — {step.message}</dd>
    </div>)}</dl>}
  </article>;
}

export function ImportResultModal({ job, open, onClose }: { job: EmployeeImportJob; open: boolean; onClose: () => void }) {
  const [filter, setFilter] = useState<ImportStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  useEffect(() => { setFilter('all'); setSearch(''); }, [job.id]);
  const rows = job.rows.filter(row => (filter === 'all' || row.status === filter) &&
    `${row.fullName} ${row.username} ${row.email} ${row.line}`.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi')));
  return <Modal isOpen={open} onClose={onClose} title="Kết quả nhập nhân viên" description={`${job.file_name} · ${JOB_LABELS[job.state]}`}
    className="!max-w-5xl" closeOnBackdropClick={false} footer={<><Button variant="secondary" leftIcon={<Download size={16} />} onClick={() => downloadCsv(reportCsv(job), `ket-qua-nhap-${job.id}.csv`)}>Tải toàn bộ kết quả CSV</Button><Button onClick={onClose}>Đóng kết quả</Button></>}>
    <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
      {job.message && <p role="status" className="rounded-md bg-status-warning-bg p-3 text-status-warning">{job.message}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Tổng kết nhập">
        {(['success', 'partial', 'failed', 'skipped', 'unknown', 'pending'] as const).map(status => <div key={status} className="rounded-md border border-edge p-3"><p className={`text-xl font-semibold ${tone(status)}`}>{job.summary[status]}</p><p className="text-xs text-content-muted">{STATUS_LABELS[status]}</p></div>)}
      </div>
      <p className="text-xs text-content-muted">Thành công một phần: đã có bước hoàn tất nhưng còn lỗi. Chưa xác định: cần đối chiếu lại trước khi thử lại. Email được chấp nhận gửi không đồng nghĩa thư đã đến hộp thư.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Lọc kết quả<select className={`${fieldClass(false)} mt-1`} value={filter} onChange={e => setFilter(e.target.value as ImportStatus | 'all')}><option value="all">Tất cả ({job.summary.total})</option>{(['success', 'partial', 'failed', 'skipped', 'unknown', 'pending'] as const).map(status => <option key={status} value={status}>{STATUS_LABELS[status]} ({job.summary[status]})</option>)}</select></label>
        <label className="text-sm">Tìm nhân viên<input className={`${fieldClass(false)} mt-1`} value={search} onChange={e => setSearch(e.target.value)} placeholder="Họ tên, tài khoản, email hoặc dòng" /></label>
      </div>
      <p className="text-xs text-content-muted" role="status">Hiển thị {rows.length}/{job.summary.total} nhân viên</p>
      <div className="space-y-3">{rows.map(row => <PersonResult key={row.line} row={row} />)}{rows.length === 0 && <p className="py-5 text-center text-content-muted">Không có nhân viên khớp bộ lọc.</p>}</div>
    </div>
  </Modal>;
}

function EmployeeDirectoryPanel({ canWrite }: { canWrite: boolean }) {
  const viewerIsAdmin = useAuth().roles?.includes('Admin') === true;
  const [directory, setDirectory] = useState<EmployeeDirectory>({ data: [], teams: [] });
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [teamFilter, setTeamFilter] = useState('all');
  const [selected, setSelected] = useState<EmployeeRecord | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = async (term = search) => { try { setDirectory(await listEmployees(term)); setMessage(''); } catch (e) { setMessage(errorText(e)); } };
  const norm = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd').toLowerCase();
  const needle = norm(search.trim());
  const visible = directory.data.filter(employee => (roleFilter === 'all' || employee.role === roleFilter) && (statusFilter === 'all' || String(employee.enabled) === statusFilter)
    && (deptFilter === 'all' || employee.department === deptFilter) && (teamFilter === 'all' || employee.teams.some(team => team.id === teamFilter))
    && (!needle || norm([employee.fullName, employee.username, employee.email, employee.department].join(' ')).includes(needle)));
  const departments = [...new Set(directory.data.map(employee => employee.department).filter(Boolean))].sort();
  const directoryFilters: FilterField[] = [
    { key: 'q', kind: 'search', label: 'Tìm kiếm', ariaLabel: 'Tìm nhân viên', placeholder: 'Tên, tài khoản, email hoặc đơn vị' },
    { key: 'role', kind: 'select', label: 'Vai trò', ariaLabel: 'Lọc vai trò', options: withAll('Tất cả vai trò', ['Employee', 'Agent', 'Manager', 'Admin'].map(role => ({ value: role, label: role }))) },
    { key: 'status', kind: 'select', label: 'Trạng thái', ariaLabel: 'Lọc trạng thái', options: withAll('Tất cả trạng thái', [{ value: 'true', label: 'Đang hoạt động' }, { value: 'false', label: 'Đã vô hiệu hóa' }]) },
    { key: 'department', kind: 'select', label: 'Đơn vị', ariaLabel: 'Lọc đơn vị', options: withAll('Tất cả đơn vị', departments.map(department => ({ value: department, label: department }))) },
    { key: 'team', kind: 'select', label: 'Nhóm xử lý', ariaLabel: 'Lọc nhóm xử lý', options: withAll('Tất cả nhóm', directory.teams.filter(team => team.active).map(team => ({ value: team.id, label: team.name }))) },
  ];
  const directoryValues = { q: search, role: roleFilter === 'all' ? '' : roleFilter, status: statusFilter === 'all' ? '' : statusFilter, department: deptFilter === 'all' ? '' : deptFilter, team: teamFilter === 'all' ? '' : teamFilter };
  const changeDirectoryFilter = (key: string, value: string) => { const next = value || 'all'; if (key === 'q') setSearch(value); else if (key === 'role') setRoleFilter(next); else if (key === 'status') setStatusFilter(next); else if (key === 'department') setDeptFilter(next); else if (key === 'team') setTeamFilter(next); };
  useEffect(() => { void load(''); }, []);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!selected) return; setBusy(true); setMessage('');
    const form = new FormData(event.currentTarget);
    try { const updated = await updateEmployee(selected.id, { fullName: String(form.get('fullName')), email: String(form.get('email')), department: String(form.get('department')), role: String(form.get('role')), enabled: form.get('enabled') === 'on', teams: form.getAll('teams').map(String) }); setSelected(updated); setDirectory(d => ({ ...d, data: d.data.map(x => x.id === updated.id ? updated : x) })); setEditing(false); }
    catch (e) { setMessage(errorText(e)); } finally { setBusy(false); }
  };
  const [action, setAction] = useState<{ kind: 'reset' | 'disable'; employee: EmployeeRecord } | null>(null);
  const [resetResult, setResetResult] = useState<{ username: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const confirmAction = async () => {
    if (!action) return; const { kind, employee } = action; setBusy(true); setMessage('');
    try {
      if (kind === 'reset') { const result = await setTemporaryPassword(employee.id); setCopied(false); setResetResult({ username: employee.username, password: result.password }); }
      else { const updated = await disableEmployee(employee.id); setSelected(null); setDirectory(d => ({ ...d, data: d.data.map(x => x.id === updated.id ? updated : x) })); }
      setAction(null);
    } catch (e) { setAction(null); setMessage(errorText(e)); } finally { setBusy(false); }
  };
  const copyPassword = async () => { if (!resetResult) return; try { await navigator.clipboard.writeText(resetResult.password); setCopied(true); } catch { setCopied(false); } };
  return <section className="rounded-lg border border-edge bg-surface p-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="dx-section-title">Danh sách nhân viên</h2><p className="mt-0.5 text-sm text-content-muted">Lọc theo từng cột, xem chi tiết và quản lý tài khoản ngay trong màn hình này.</p></div><Button size="sm" variant="secondary" leftIcon={<RefreshCw size={15} />} onClick={() => void load('')}>Làm mới</Button></div>
    <div className="mt-3"><FilterBar ariaLabel="Bộ lọc danh sách nhân viên" fields={directoryFilters} values={directoryValues} onChange={changeDirectoryFilter} summary={`${visible.length} / ${directory.data.length} nhân viên`}
      onReset={() => { setSearch(''); setRoleFilter('all'); setStatusFilter('all'); setDeptFilter('all'); setTeamFilter('all'); }} /></div>
    {message && <p role="alert" className="mt-3 rounded-md bg-status-danger-bg p-3 text-sm text-status-danger">{message}</p>}
    <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[900px] border border-edge border-collapse text-left text-sm"><thead><tr className="bg-surface-muted text-xs text-content-muted"><th className="w-14 border border-edge p-2 text-center">STT</th><th className="w-[8.5rem] whitespace-nowrap border border-edge p-2">Thao tác</th><th className="border border-edge p-2">Nhân viên</th><th className="border border-edge p-2">Email</th><th className="border border-edge p-2">Đơn vị</th><th className="border border-edge p-2">Vai trò</th><th className="border border-edge p-2">Trạng thái</th></tr></thead><tbody>{visible.map((employee, index) => <tr key={employee.id} className="align-top odd:bg-surface even:bg-surface-muted/40"><td className="border border-edge p-2 text-center tabular-nums text-content-muted">{index + 1}</td><td className="border border-edge p-2"><div className="flex flex-nowrap gap-1"><Button size="sm" className="h-7 w-7 !px-0" variant="secondary" aria-label={`Xem ${employee.username}`} title="Xem chi tiết" leftIcon={<Eye size={14} />} onClick={() => { setSelected(employee); setEditing(false); }} />{canWrite && <><Button size="sm" className="h-7 w-7 !px-0" variant="secondary" aria-label={`Sửa ${employee.username}`} title="Sửa nhân viên" leftIcon={<Pencil size={14} />} onClick={() => { setSelected(employee); setEditing(true); }} /><Button size="sm" className="h-7 w-7 !px-0" variant="dangerOutline" aria-label={`Vô hiệu hóa ${employee.username}`} title={employee.enabled ? 'Vô hiệu hóa tài khoản' : 'Tài khoản đã vô hiệu hóa'} disabled={!employee.enabled || busy} leftIcon={<Ban size={14} />} onClick={() => setAction({ kind: 'disable', employee })} /><Button size="sm" className="h-7 w-7 !px-0" variant="secondary" aria-label={`Đặt lại mật khẩu cho ${employee.username}`} title="Đặt lại mật khẩu về mặc định" disabled={busy} leftIcon={<KeyRound size={14} />} onClick={() => setAction({ kind: 'reset', employee })} /></>}</div></td><td className="border border-edge p-2"><b>{employee.fullName || employee.username}</b><br /><span className="text-xs text-content-muted">{employee.username}</span></td><td className="border border-edge p-2">{employee.email}</td><td className="border border-edge p-2">{employee.department || '—'}</td><td className="border border-edge p-2">{employee.role}</td><td className="border border-edge p-2">{employee.enabled ? 'Đang hoạt động' : 'Đã vô hiệu hóa'}</td></tr>)}</tbody></table>{directory.data.length === 0 && <p className="p-5 text-center text-content-muted">Không có nhân viên phù hợp.</p>}</div>
    <Modal isOpen={Boolean(selected)} onClose={() => setSelected(null)} title={editing ? 'Sửa nhân viên' : 'Chi tiết nhân viên'} className="!max-w-2xl" footer={!editing && selected ? <><Button onClick={() => setSelected(null)}>Đóng</Button></> : undefined}>
      {selected && (editing ? <form className="grid gap-3" onSubmit={save}><label>Họ tên<input name="fullName" required defaultValue={selected.fullName} className={`${fieldClass(false)} mt-1`} /></label><label>Email<input name="email" type="email" required defaultValue={selected.email} className={`${fieldClass(false)} mt-1`} /></label><label>Department<input name="department" required defaultValue={selected.department} className={`${fieldClass(false)} mt-1`} /></label><label>Role<select name="role" defaultValue={selected.role} className={`${fieldClass(false)} mt-1`}><option>Employee</option><option>Agent</option><option>Manager</option>{(viewerIsAdmin || selected.role === 'Admin') && <option disabled={!viewerIsAdmin}>Admin</option>}</select></label><fieldset><legend className="font-medium">Teams</legend>{directory.teams.filter(t => t.active).map(team => <label key={team.id} className="mr-4 inline-flex gap-2"><input type="checkbox" name="teams" value={team.id} defaultChecked={selected.teams.some(x => x.id === team.id)} />{team.name}</label>)}</fieldset><label className="inline-flex gap-2"><input type="checkbox" name="enabled" defaultChecked={selected.enabled} /> enabled</label><div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setEditing(false)}>Hủy</Button><Button type="submit" isLoading={busy}>Lưu</Button></div></form> : <dl className="grid gap-2 sm:grid-cols-2"><div><dt className="text-xs text-content-muted">Tài khoản</dt><dd>{selected.username}</dd></div><div><dt className="text-xs text-content-muted">Email</dt><dd>{selected.email}</dd></div><div><dt className="text-xs text-content-muted">Họ tên</dt><dd>{selected.fullName}</dd></div><div><dt className="text-xs text-content-muted">Department</dt><dd>{selected.department || '—'}</dd></div><div><dt className="text-xs text-content-muted">Role</dt><dd>{selected.role}</dd></div><div><dt className="text-xs text-content-muted">Teams</dt><dd>{selected.teams.map(t => t.name).join(', ') || '—'}</dd></div></dl>)}
    </Modal>
    <Modal isOpen={Boolean(action)} onClose={() => !busy && setAction(null)} size="md" title={action?.kind === 'reset' ? 'Đặt lại mật khẩu' : 'Vô hiệu hóa tài khoản'}
      description={action?.kind === 'reset' ? 'Mật khẩu sẽ được đặt về giá trị mặc định của hệ thống.' : 'Tài khoản sẽ không đăng nhập được nữa nhưng không bị xóa.'}
      footer={<><Button variant="secondary" disabled={busy} onClick={() => setAction(null)}>Hủy</Button><Button variant={action?.kind === 'disable' ? 'danger' : 'primary'} isLoading={busy} onClick={() => void confirmAction()}>{action?.kind === 'reset' ? 'Đặt lại mật khẩu' : 'Vô hiệu hóa'}</Button></>}>
      {action && <div className="space-y-3 text-sm">
        <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1.5 rounded-md border border-edge bg-surface-muted p-3">
          <dt className="text-content-muted">Tài khoản</dt><dd className="font-medium">{action.employee.username}</dd>
          <dt className="text-content-muted">Họ tên</dt><dd>{action.employee.fullName || '—'}</dd>
          <dt className="text-content-muted">Email</dt><dd className="break-all">{action.employee.email || '—'}</dd>
          <dt className="text-content-muted">Vai trò</dt><dd>{action.employee.role}</dd>
        </dl>
        {action.kind === 'reset'
          ? <ul className="list-disc space-y-1 pl-5 text-content-muted"><li>Mật khẩu mới là mật khẩu mặc định; bạn sẽ thấy nó ở bước tiếp theo.</li><li>Người dùng bắt buộc đổi mật khẩu ở lần đăng nhập tiếp theo.</li><li>Bước xác minh email (nếu còn) được bỏ qua.</li></ul>
          : <ul className="list-disc space-y-1 pl-5 text-content-muted"><li>Người dùng bị đăng xuất khỏi mọi phiên khi hết hạn token.</li><li>Dữ liệu và phiếu của họ được giữ nguyên.</li><li>Bật lại được bằng nút Sửa, tích "enabled".</li></ul>}
      </div>}
    </Modal>
    <Modal isOpen={Boolean(resetResult)} onClose={() => setResetResult(null)} size="md" title="Đã đặt lại mật khẩu" description="Gửi mật khẩu này cho người dùng qua kênh an toàn."
      footer={<Button onClick={() => setResetResult(null)}>Đóng</Button>}>
      {resetResult && <div className="space-y-3 text-sm">
        <p>Tài khoản <b>{resetResult.username}</b> đã được đặt lại mật khẩu.</p>
        <div className="flex items-center justify-between gap-3 rounded-md border border-edge bg-surface-muted p-3">
          <code className="select-all text-base font-semibold tracking-wide" aria-label="Mật khẩu mặc định">{resetResult.password}</code>
          <Button size="sm" variant="secondary" onClick={() => void copyPassword()}>{copied ? 'Đã sao chép' : 'Sao chép'}</Button>
        </div>
        <p className="text-content-muted">Người dùng sẽ được yêu cầu đổi mật khẩu khi đăng nhập lần tới.</p>
      </div>}
    </Modal>
  </section>;
}

export function EmployeeImportPage() {
  const { profile, roles } = useAuth();
  const allowed = profile?.employee_import_enabled === true;
  const isAdmin = roles?.includes('Admin') === true;
  const canWrite = isAdmin || roles?.includes('Manager' as never) || roles?.includes('employee-import' as never);
  const [params, setParams] = useSearchParams();
  const jobId = params.get('lan-nhap');
  const [job, setJob] = useState<EmployeeImportJob | null>(null);
  const [history, setHistory] = useState<ImportHistoryItem[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [pollError, setPollError] = useState('');
  const [busy, setBusy] = useState(false);
  const [skipInvalid, setSkipInvalid] = useState(false);
  const [open, setOpen] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const actionLock = useRef(false);
  const openedJob = useRef('');
  const mounted = useRef(true);
  const input = useRef<HTMLInputElement>(null);
  const processing = job?.state === 'validating' || job?.state === 'running';
  const loadingJob = Boolean(jobId && job?.id !== jobId);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!allowed) return;
    let active = true;
    void listEmployeeImports().then(result => { if (active) setHistory(result.data); }).catch(() => { /* Current job remains recoverable by URL. */ });
    return () => { active = false; };
  }, [allowed, refresh, job?.state]);
  useEffect(() => {
    if (!allowed || !jobId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const poll = async () => {
      let again = true;
      try {
        const result = await getEmployeeImport(jobId, AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
        if (!active) return;
        setJob(result); setPollError('');
        again = result.state === 'validating' || result.state === 'running';
        if (TERMINAL.has(result.state) && openedJob.current !== result.id) { openedJob.current = result.id; setOpen(true); }
      } catch (e) {
        if (!active) return;
        setPollError(`Chưa đọc được kết quả. Lần nhập có thể vẫn đang xử lý; không nhập lại tệp lúc này. ${errorText(e)}`);
      }
      if (active && again) timer = setTimeout(() => void poll(), 1500);
    };
    void poll();
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [allowed, jobId, refresh]);

  if (!allowed) return <AccessNotice message="Chỉ kỹ thuật viên, quản lý hoặc tài khoản được cấp quyền nhập nhân viên mới dùng được chức năng này." />;
  const selectJob = (id: string) => {
    setOpen(false); setJob(null); setError(''); setPollError(''); setSkipInvalid(false); openedJob.current = '';
    setParams({ 'lan-nhap': id }); setRefresh(n => n + 1);
  };
  const preview = async () => {
    if (!file || actionLock.current) return;
    actionLock.current = true; setBusy(true); setError('');
    try {
      const csv = await readEmployeeFile(file);
      const result = await previewEmployees(file.name, csv);
      if (!mounted.current) return;
      setJob(result); setSkipInvalid(false); setParams({ 'lan-nhap': result.id }); setRefresh(n => n + 1);
    } catch (e) { if (mounted.current) setError(errorText(e)); }
    finally { actionLock.current = false; if (mounted.current) setBusy(false); }
  };
  const confirm = async () => {
    if (!job || job.state !== 'ready' || actionLock.current) return;
    actionLock.current = true; setBusy(true); setError('');
    try { const result = await confirmEmployees(job.id, skipInvalid); if (mounted.current) setJob(result); }
    catch (e) { if (mounted.current) setError(`Chưa xác nhận được phản hồi. Đang đọc lại kết quả để tránh nhập trùng. ${errorText(e)}`); }
    finally { actionLock.current = false; if (mounted.current) { setBusy(false); setRefresh(n => n + 1); } }
  };
  const reset = () => {
    setParams({}); setJob(null); setFile(null); setOpen(false); setError(''); setPollError(''); setSkipInvalid(false);
    if (input.current) input.current.value = '';
  };
  const invalid = job?.rows.filter(row => row.action === 'error').length || 0;
  const valid = (job?.rows.length || 0) - invalid;
  return <div className="mx-auto w-full max-w-[1440px] space-y-4">
    <header className="flex flex-wrap items-end justify-between gap-3 border-b border-edge pb-3">
      <div>
        <h1 className="dx-page-title flex items-center gap-2"><Users size={22} /> Nhập nhân viên</h1>
        <p className="mt-0.5 text-sm text-content-muted">Chọn CSV → kiểm tra từng người → xác nhận nhập → xem kết quả chi tiết.</p>
      </div>
      <Button variant="secondary" size="sm" leftIcon={<Download size={15} />} onClick={() => downloadCsv('\uFEFF' + TEMPLATE, 'nhan-vien.mau.csv')}>Tải file mẫu</Button>
    </header>
    {error && <p role="alert" className="rounded-md border border-status-danger-border bg-status-danger-bg p-3 text-sm text-status-danger">{error}</p>}
    {pollError && <p role="alert" className="rounded-md border border-status-warning-border bg-status-warning-bg p-3 text-sm text-status-warning">{pollError}</p>}
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,1fr)]">
      <div className="min-w-0 space-y-4">
        {!jobId && <section className="rounded-lg border border-edge bg-surface p-4">
          <div className="mb-3">
            <h2 className="dx-section-title">1. Chọn danh sách nhân viên</h2>
            <p className="mt-0.5 text-sm text-content-muted">Tải CSV lên để kiểm tra từng người trước khi xác nhận nhập.</p>
          </div>
          <div className="rounded-md border border-dashed border-edge-strong bg-background p-4">
            <label className="block text-sm font-medium">File CSV<input ref={input} type="file" accept=".csv,text/csv" disabled={busy} className="mt-2 block min-h-11 w-full min-w-0 rounded-md border border-edge bg-surface p-2.5 text-sm" onChange={e => { setFile(e.target.files?.[0] || null); setError(''); }} /></label>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <Button className="w-full sm:w-auto" onClick={() => void preview()} disabled={!file} isLoading={busy} leftIcon={<FileUp size={16} />}>Kiểm tra và xem trước</Button>
              {file && <span className="text-xs text-content-muted truncate max-w-xs">{file.name}</span>}
            </div>
          </div>
        </section>}
        {loadingJob && <p role="status" className="rounded-lg border border-edge bg-surface p-4 text-sm text-content-muted">Đang tải lần nhập…</p>}
        {job && <section className="space-y-3.5 rounded-lg border border-edge bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge-subtle pb-3"><div><h2 className="dx-section-title break-all">{job.file_name}</h2><p className="mt-0.5 text-xs sm:text-sm text-content-muted" role="status">{JOB_LABELS[job.state]} · {job.summary.total} nhân viên{job.state === 'running' ? ` · Đã xử lý ${job.summary.total - job.summary.pending}/${job.summary.total}` : ''}</p></div>
            <Button variant="secondary" size="sm" disabled={busy} leftIcon={<RefreshCw size={15} />} onClick={() => setRefresh(n => n + 1)}>Đọc lại kết quả</Button></div>
          {processing && <p className="rounded-md bg-primary-tint p-3 text-sm text-primary-text">Hệ thống đang xử lý. Bạn có thể tải lại trang để tiếp tục xem tiến độ; không cần gửi lại tệp.</p>}
          {job.state === 'ready' && <>
            <p className="text-sm font-medium">{valid} dòng hợp lệ · {invalid} dòng lỗi. <span className="font-normal text-content-muted">Chưa tạo hay thay đổi tài khoản.</span></p>
            <div className="max-h-[45vh] space-y-2.5 overflow-y-auto">{job.rows.map(row => <PersonResult key={row.line} row={row} preview />)}</div>
            <p className="rounded-md bg-status-warning-bg p-3 text-xs leading-relaxed text-status-warning">Khi xác nhận, tài khoản mới được tạo và gửi email đặt mật khẩu (liên kết có hiệu lực 24 giờ). Keycloak cần cấu hình SMTP. Tài khoản đã có chỉ được bổ sung thông tin còn thiếu, không tự thay email hoặc vai trò.</p>
            {invalid > 0 && <label className="flex min-h-11 items-start gap-2 py-1 text-sm"><input type="checkbox" checked={skipInvalid} disabled={busy} onChange={e => setSkipInvalid(e.target.checked)} className="mt-1" />Tôi đồng ý bỏ qua {invalid} dòng lỗi và chỉ nhập {valid} dòng hợp lệ.</label>}
            <Button onClick={() => void confirm()} isLoading={busy} disabled={!valid || (invalid > 0 && !skipInvalid) || Boolean(pollError)}>Xác nhận nhập {valid} nhân viên và gửi email kích hoạt</Button>
          </>}
          {TERMINAL.has(job.state) && <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm">Thành công: <strong>{job.summary.success}</strong> · Một phần: <strong>{job.summary.partial}</strong> · Thất bại: <strong>{job.summary.failed}</strong> · Bỏ qua: <strong>{job.summary.skipped}</strong> · Chưa xác định: <strong>{job.summary.unknown}</strong></p><Button size="sm" onClick={() => setOpen(true)}>Xem kết quả chi tiết</Button></div>}
          {!processing && !busy && <div><Button variant="secondary" size="sm" onClick={reset}>Chọn file mới</Button></div>}
        </section>}
      </div>
      <div className="min-w-0 space-y-4">
        <section className="rounded-lg border border-edge bg-surface p-4 text-sm">
          <h2 className="text-sm font-semibold text-content">Hướng dẫn tệp CSV</h2>
          <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-content-muted">CSV UTF-8, tối đa 1 MiB và 500 nhân viên. Các cột: tài khoản, họ tên, email, vai trò, nhóm xử lý; đơn vị là tùy chọn. Dùng đúng tên cột trong file mẫu.</p>
          <p className="mt-2 text-xs leading-relaxed text-content-muted">Employee: nhân viên · Agent: kỹ thuật viên · Manager: quản lý · Admin: quản trị hệ thống (chỉ Admin được nhập). Nhiều nhóm cách nhau bằng dấu chấm phẩy. Không nhập mật khẩu trong file.</p>
          {roles?.includes('Agent') && !roles.includes('Manager') && <p className="mt-2 rounded-md bg-surface-muted p-2.5 text-xs text-content-muted">Kỹ thuật viên được nhập tài khoản nhân viên (Employee). Nhờ quản lý nhập tài khoản có vai trò Agent hoặc Manager.</p>}
        </section>
        <section className="space-y-2.5 rounded-lg border border-edge bg-surface p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-content">Các lần nhập gần đây của bạn</h2>
            <span className="text-xs text-content-muted">Tối đa 20 lần</span>
          </div>
          {history.length === 0 && <p className="text-[0.8125rem] text-content-muted">Chưa có lần nhập nào để hiển thị.</p>}
          {history.length > 0 && <ul className="divide-y divide-edge rounded-md border border-edge bg-background">{history.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5"><div className="min-w-0"><p className="break-all text-[0.8125rem] font-medium">{item.file_name}</p><p className="text-xs text-content-muted">{new Date(item.created_at).toLocaleString('vi-VN')} · {JOB_LABELS[item.state]} · {item.summary.total} người</p></div><Button variant="secondary" size="sm" disabled={busy || Boolean(processing)} onClick={() => selectJob(item.id)}>Xem lần nhập</Button></li>)}</ul>}
        </section>
      </div>
    </div>
    {roles?.some(role => ['Agent', 'Manager', 'Admin', 'employee-import'].includes(role as string)) && <EmployeeDirectoryPanel canWrite={Boolean(canWrite)} />}
    {job && <ImportResultModal job={job} open={open} onClose={() => setOpen(false)} />}
  </div>;
}
