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

import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Header, HttpCode, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsArray, IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length, MaxLength, Matches } from 'class-validator';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { AuthRequest, JwtGuard, type UserClaims } from './auth';
import { Database } from './database';
import csvCore from './employee-csv.cjs';

export const IMPORT_PERMISSION = 'employee-import';
export const IMPORT_LOCK = 732032;
export function canImportEmployees(claims: UserClaims) {
  return claims.realm_access.roles.some(role => ['Agent', 'Manager', 'Admin', IMPORT_PERMISSION].includes(role));
}
export function importRolesFor(claims: UserClaims): readonly string[] {
  const roles = claims.realm_access.roles;
  // Chỉ Admin được cấp/đổi vai trò Admin; Manager và quyền employee-import dừng ở Manager (chống leo thang đặc quyền).
  if (roles.includes('Admin')) return csvCore.ROLES;
  if (roles.includes('Manager') || roles.includes(IMPORT_PERMISSION)) return csvCore.ROLES.filter((r: string) => r !== 'Admin');
  return roles.includes('Agent') ? ['Employee'] : [];
}
export function restrictImportRoles(rows: ImportRow[], allowedRoles: readonly string[]) {
  for (const row of rows) if (!allowedRoles.includes(row.role)) {
    const message = 'Bạn không có quyền nhập nhân viên với vai trò này. Kỹ thuật viên chỉ được nhập vai trò Employee.';
    if (!row.errors.includes(message)) row.errors.push(message);
    row.action = 'error'; row.status = 'failed';
  }
}
export type StepName = 'account' | 'department' | 'role' | 'teams' | 'invitation';
export type Step = { name: StepName; status: 'pending' | 'running' | 'success' | 'skipped' | 'failed' | 'unknown'; message: string };
export interface ImportRow {
  line: number; username: string; fullName: string; email: string; role: string; teams: string[]; department: string;
  errors: string[]; warnings: string[]; action: 'create' | 'update' | 'skip' | 'error';
  status: 'pending' | 'success' | 'partial' | 'failed' | 'skipped' | 'unknown'; steps: Step[];
  userId?: string; addRole?: boolean; setDepartment?: boolean; addTeams?: Team[]; teamRefs?: Team[];
}
interface Team { id: string; name: string; active: boolean; members: string[] }
export interface ImportJob {
  id: string; owner_id: string; file_name: string; state: 'validating' | 'ready' | 'running' | 'completed' | 'interrupted';
  created_at: string; updated_at: string; report: { rows: ImportRow[]; message?: string };
}
export type AdminCall = (path: string, method?: string, body?: unknown) => Promise<any>;
/** Lỗi từ dịch vụ tài khoản; `status` là mã HTTP trả cho client (bộ lọc lỗi toàn cục, mặc định 502). */
export class ImportFailure extends Error {
  constructor(message: string, public uncertain = false, public status?: number) { super(message); }
}
export function safeImportError(error: unknown) {
  return error instanceof ImportFailure ? error.message : 'Dịch vụ chưa sẵn sàng. Kiểm tra cấu hình và thử lại.';
}

// Dedicated realm service account; no master admin credentials enter the web API.
export function directoryClient(env = process.env, fetcher = fetch): AdminCall {
  const base = (env.EMPLOYEE_IMPORT_KEYCLOAK_URL || '').replace(/\/+$/, '');
  const realm = encodeURIComponent(env.KEYCLOAK_REALM || 'dxdesk');
  let token = '', expires = 0;
  const call = async (url: string, options: RequestInit) => {
    let response: Response;
    try { response = await fetcher(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(15000) }); }
    catch { throw new ImportFailure('Không nhận được phản hồi từ dịch vụ tài khoản; cần đối chiếu lại trước khi thử lại.', true, 503); }
    if (!response.ok) {
      const messages: Record<number, string> = {
        400: 'Dịch vụ tài khoản từ chối dữ liệu. Kiểm tra hồ sơ và cấu hình email.',
        401: 'Danh tính dịch vụ nhập nhân viên hết hạn hoặc cấu hình sai.',
        403: 'Dịch vụ nhập nhân viên thiếu quyền quản lý tài khoản.',
        404: 'Tài khoản hoặc vai trò không còn tồn tại.',
        409: 'Tài khoản hoặc email đã tồn tại. Hãy kiểm tra lại dữ liệu.',
        429: 'Dịch vụ tài khoản đang giới hạn số yêu cầu. Thử lại sau.',
      };
      throw new ImportFailure(messages[response.status] || `Dịch vụ tài khoản báo lỗi HTTP ${response.status}.`, response.status >= 500,
        [400, 404, 409, 429].includes(response.status) ? response.status : 502);
    }
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  };
  return async (path, method = 'GET', body) => {
    if (!base || !env.EMPLOYEE_IMPORT_CLIENT_SECRET) throw new ImportFailure('Chưa cấu hình dịch vụ nhập nhân viên (EMPLOYEE_IMPORT_CLIENT_SECRET).', false, 503);
    if (Date.now() >= expires) {
      const result = await call(`${base}/realms/${realm}/protocol/openid-connect/token`, { method: 'POST', body: new URLSearchParams({
        grant_type: 'client_credentials', client_id: 'dxdesk-employee-import', client_secret: env.EMPLOYEE_IMPORT_CLIENT_SECRET,
      }) });
      token = result.access_token;
      expires = Date.now() + Math.max(1, Number(result.expires_in) - 30) * 1000;
    }
    return call(`${base}/admin/realms/${realm}${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  };
}

export function parseImport(csv: string): ImportRow[] {
  if (Buffer.byteLength(csv, 'utf8') > 1024 * 1024) throw new BadRequestException('Tệp CSV tối đa 1 MiB.');
  if (csv.includes('\uFFFD') || csv.includes('\0')) throw new BadRequestException('Tệp phải dùng mã hóa UTF-8.');
  let rows: ImportRow[];
  try { rows = csvCore.readEmployees(csv) as unknown as ImportRow[]; }
  catch (error) { throw new BadRequestException((error as Error).message); }
  if (rows.length > 500) throw new BadRequestException('Mỗi lần nhập tối đa 500 nhân viên.');
  for (const row of rows) {
    if (row.teams.length > 100) row.errors.push('Mỗi nhân viên tối đa 100 nhóm.');
    row.action = row.errors.length ? 'error' : 'skip';
    row.status = row.errors.length ? 'failed' : 'pending';
    row.steps = [];
  }
  return rows;
}

export async function prepareRow(row: ImportRow, admin: AdminCall, teams: Team[]) {
  const directory = {
    findByUsername: async (name: string) => (await admin('/users?exact=true&username=' + encodeURIComponent(name))).find((u: any) => u.username === name),
    findByEmail: async (email: string) => (await admin('/users?exact=true&email=' + encodeURIComponent(email))).find((u: any) => u.email?.toLowerCase() === email),
    realmRoles: (id: string) => admin(`/users/${encodeURIComponent(id)}/role-mappings/realm`),
  };
  await csvCore.planImport([row], directory, teams);
  if (row.action === 'error') { row.status = 'failed'; return; }
  const existing = row.userId ? await admin('/users/' + encodeURIComponent(row.userId)) : null;
  if (existing && (!existing.enabled || existing.email?.toLowerCase() !== row.email)) {
    row.errors.push('Tài khoản đang khóa hoặc email hiện tại không khớp; cần quản trị viên đối chiếu.');
    row.action = 'error'; row.status = 'failed'; return;
  }
  // A failed invitation can be retried by re-importing an account still requiring password setup.
  const invite = row.action === 'create' || existing?.requiredActions?.includes('UPDATE_PASSWORD');
  if (invite && row.action === 'skip') row.action = 'update';
  row.steps = [
    { name: 'account', status: row.action === 'create' ? 'pending' : 'skipped', message: row.action === 'create' ? 'Tạo tài khoản.' : 'Dùng tài khoản hiện có.' },
    { name: 'department', status: row.setDepartment ? 'pending' : 'skipped', message: row.setDepartment ? 'Bổ sung đơn vị.' : 'Giữ nguyên đơn vị.' },
    { name: 'role', status: row.addRole ? 'pending' : 'skipped', message: row.addRole ? `Gán vai trò ${row.role}.` : 'Vai trò đã có.' },
    { name: 'teams', status: row.addTeams?.length ? 'pending' : 'skipped', message: row.addTeams?.length ? `Thêm vào ${row.addTeams.map(t => t.name).join('; ')}.` : 'Không có nhóm cần bổ sung.' },
    { name: 'invitation', status: invite ? 'pending' : 'skipped', message: invite ? 'Gửi email đặt mật khẩu (cần SMTP của Keycloak).' : 'Không gửi lại email cho tài khoản đã kích hoạt.' },
  ];
  row.status = 'pending';
}

export async function executeRow(row: ImportRow, admin: AdminCall, roster: (row: ImportRow) => Promise<void>, save: () => Promise<void>) {
  if (row.action === 'error') { row.status = 'failed'; await save(); return; }
  if (row.action === 'skip') { row.status = 'skipped'; await save(); return; }
  for (const step of row.steps) {
    if (step.status !== 'pending') continue;
    step.status = 'running';
    await save(); // Persist intent before any external write; interrupted writes are never called successful.
    try {
      if (step.name === 'account') {
        await admin('/users', 'POST', { username: row.username, email: row.email, ...csvCore.splitName(row.fullName),
          enabled: true, emailVerified: false, requiredActions: ['VERIFY_EMAIL', 'UPDATE_PASSWORD'] });
        const users = await admin('/users?exact=true&username=' + encodeURIComponent(row.username));
        row.userId = users.find((u: any) => u.username === row.username)?.id;
        if (!row.userId) throw new ImportFailure('Đã gửi yêu cầu tạo nhưng chưa xác định được tài khoản; cần đối chiếu.', true);
      } else {
        if (!row.userId) throw new ImportFailure('Chưa có định danh tài khoản để thực hiện bước tiếp theo.');
        const path = '/users/' + encodeURIComponent(row.userId);
        if (step.name === 'department') {
          const user = await admin(path);
          if (user.attributes?.department?.[0] && user.attributes.department[0] !== row.department) throw new ImportFailure('Đơn vị đã thay đổi sau khi xem trước; không ghi đè.');
          await admin(path, 'PUT', { ...user, attributes: { ...user.attributes, department: [row.department] } });
        }
        if (step.name === 'role') {
          const roles = await admin(path + '/role-mappings/realm');
          if (roles.some((r: any) => csvCore.ROLES.includes(r.name) && r.name !== row.role)) throw new ImportFailure('Vai trò đã thay đổi; không tự đổi quyền tài khoản.');
          await admin(path + '/role-mappings/realm', 'POST', [await admin('/roles/' + encodeURIComponent(row.role))]);
        }
        if (step.name === 'teams') await roster(row);
        if (step.name === 'invitation') await admin(path + '/execute-actions-email?lifespan=86400', 'PUT', ['VERIFY_EMAIL', 'UPDATE_PASSWORD']);
      }
      step.status = 'success';
      step.message = step.name === 'invitation' ? 'Dịch vụ đã chấp nhận gửi email đặt mật khẩu; chưa xác nhận thư đã đến hộp thư.' : 'Đã hoàn thành: ' + step.message;
    } catch (error) {
      step.status = error instanceof ImportFailure && error.uncertain ? 'unknown' : 'failed';
      step.message = safeImportError(error);
      row.errors.push(step.message);
      for (const next of row.steps) if (next.status === 'pending') { next.status = 'skipped'; next.message = 'Chưa thực hiện vì bước trước gặp lỗi.'; }
      row.status = step.status === 'unknown' ? 'unknown' : row.steps.some(s => s.status === 'success') ? 'partial' : 'failed';
      await save(); return;
    }
    await save();
  }
  row.status = 'success';
  await save();
}

export function publicJob(job: ImportJob) {
  const rows = job.report.rows.map(({ addRole, setDepartment, addTeams, teamRefs, ...row }) => row);
  const count = (status: ImportRow['status']) => rows.filter(r => r.status === status).length;
  return { id: job.id, file_name: job.file_name, state: job.state, created_at: job.created_at, updated_at: job.updated_at,
    message: job.report.message, rows, summary: { total: rows.length, success: count('success'), partial: count('partial'),
      failed: count('failed'), skipped: count('skipped'), unknown: count('unknown'), pending: count('pending') } };
}

export class PreviewEmployees {
  @IsString() @Length(1, 255) file_name!: string;
  @IsString() @MaxLength(1024 * 1024) csv!: string;
}
export class ConfirmEmployees { @IsBoolean() skip_invalid!: boolean; }

export interface EmployeeRecord {
  id: string; username: string; fullName: string; email: string; department: string;
  role: string; teams: { id: string; name: string }[]; enabled: boolean;
}
export class UpdateEmployee {
  @IsString() @Length(1, 255) fullName!: string;
  @IsEmail() @MaxLength(255) email!: string;
  @IsString() @MaxLength(63) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) department!: string;
  @IsIn(csvCore.ROLES) role!: string;
  @IsArray() @IsString({ each: true }) teams!: string[];
  @IsBoolean() enabled!: boolean;
}
/**
 * Mật khẩu mặc định khi quản trị đặt lại; người dùng bị buộc đổi ngay ở lần đăng nhập kế tiếp.
 * Phải đạt cùng quy tắc với mật khẩu tự nhập (12-128 ký tự ASCII) vì realm công khai có `length(12)`.
 */
export const DEFAULT_RESET_PASSWORD = 'DXDesk@2026!';
export const TEMPORARY_PASSWORD_PATTERN = /^[\x21-\x7e]{12,128}$/;
export class SetTemporaryPassword {
  @IsOptional() @IsString() @Length(12, 128) password?: string;
}

@Injectable()
export class EmployeeImportService {
  constructor(private readonly db: Database) {}
  private async lock() {
    const client = await this.db.pool.connect();
    try {
      if (!(await client.query('SELECT pg_try_advisory_lock($1) AS locked', [IMPORT_LOCK])).rows[0].locked) {
        throw new ConflictException('Một lần nhập khác đang xử lý. Vui lòng chờ hoàn tất.');
      }
      return client;
    } catch (error) { client.release(); throw error; }
  }
  private async release(client: PoolClient) {
    try { await client.query('SELECT pg_advisory_unlock($1)', [IMPORT_LOCK]); client.release(); }
    catch { client.release(true); }
  }
  private async save(client: PoolClient, job: ImportJob) {
    const result = await client.query('UPDATE private.employee_imports SET state=$2,report=$3::jsonb,updated_at=now() WHERE id=$1 RETURNING updated_at', [job.id, job.state, JSON.stringify(job.report)]);
    job.updated_at = result.rows[0].updated_at;
  }
  // Acquiring the global lock proves no importer is alive, including in another API process.
  private async recover(client: PoolClient) {
    const jobs = (await client.query("SELECT * FROM private.employee_imports WHERE state IN ('running','validating')")).rows as ImportJob[];
    for (const job of jobs) {
      job.state = 'interrupted'; job.report.message = 'Lần nhập bị gián đoạn. Đối chiếu các dòng chưa rõ kết quả trước khi nhập lại.';
      for (const row of job.report.rows) if (row.status === 'pending') {
        row.status = 'unknown';
        for (const step of row.steps) if (step.status === 'running') { step.status = 'unknown'; step.message = 'Chưa xác định kết quả do dịch vụ bị gián đoạn.'; }
      }
      await this.save(client, job);
    }
  }
  async get(owner: string, id: string) {
    // Detect a restarted worker without automatically repeating its external side effects.
    try { const client = await this.lock(); try { await this.recover(client); } finally { await this.release(client); } }
    catch (error) { if (!(error instanceof ConflictException)) throw error; }
    const job = (await this.db.pool.query('SELECT * FROM private.employee_imports WHERE id=$1 AND owner_id=$2', [id, owner])).rows[0];
    if (!job) throw new NotFoundException('Không tìm thấy lần nhập của bạn.');
    return publicJob(job);
  }
  async history(owner: string) {
    const jobs = (await this.db.pool.query('SELECT * FROM private.employee_imports WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 20', [owner])).rows;
    return { data: jobs.map((job: ImportJob) => { const { rows, ...item } = publicJob(job); return item; }) };
  }
  async preview(owner: string, body: PreviewEmployees, allowedRoles: readonly string[] = ['Employee']) {
    if (!/\.csv$/i.test(body.file_name)) throw new BadRequestException('Chọn tệp .csv UTF-8.');
    const rows = parseImport(body.csv);
    restrictImportRoles(rows, allowedRoles);
    const client = await this.lock();
    try {
      await this.recover(client);
      const job = (await client.query("INSERT INTO private.employee_imports(id,owner_id,file_name,state,report) VALUES($1,$2,$3,'validating',$4::jsonb) RETURNING *", [randomUUID(), owner, body.file_name, JSON.stringify({ rows })])).rows[0] as ImportJob;
      void this.process(client, job, false);
      return publicJob(job);
    } catch (error) { await this.release(client); throw error; }
  }
  async confirm(owner: string, id: string, skipInvalid: boolean, allowedRoles: readonly string[] = ['Employee']) {
    const client = await this.lock();
    try {
      await this.recover(client);
      const job = (await client.query('SELECT * FROM private.employee_imports WHERE id=$1 AND owner_id=$2', [id, owner])).rows[0] as ImportJob | undefined;
      if (!job) throw new NotFoundException('Không tìm thấy lần nhập của bạn.');
      if (job.state !== 'ready') { await this.release(client); return publicJob(job); }
      // A role can be revoked between preview and confirmation. Recheck the current actor before writes.
      restrictImportRoles(job.report.rows, allowedRoles);
      if (job.report.rows.some(r => r.action === 'error') && !skipInvalid) throw new BadRequestException('Tệp còn dòng lỗi. Sửa tệp hoặc xác nhận chỉ nhập dòng hợp lệ.');
      job.state = 'running'; await this.save(client, job);
      void this.process(client, job, true);
      return publicJob(job);
    } catch (error) { await this.release(client); throw error; }
  }
  /** Báo cho Admin khi một lần nhập đã tạo tài khoản mới; lỗi thông báo không làm hỏng lần nhập. */
  private async notifyImported(job: ImportJob) {
    const created = job.report.rows.filter(row => row.action === 'create' && row.status === 'success').length;
    if (!created) return;
    try { await this.db.pool.query('SELECT private.notify_admins($1,$2,$3)', [`Đã nhập ${created} tài khoản nhân viên mới`, job.file_name, job.owner_id]); }
    catch { console.error('Account notification failed', { id: job.id }); }
  }
  async listEmployees(admin: AdminCall, query = ''): Promise<{ data: EmployeeRecord[]; teams: { id: string; name: string; active: boolean }[] }> {
    const users = await admin('/users?max=1000&search=' + encodeURIComponent(query.trim()));
    const teams: Team[] = (await this.db.pool.query('SELECT private.employee_import_teams() AS teams')).rows[0].teams;
    const records = await Promise.all((users as any[]).map(async user => {
      const roles = await admin(`/users/${encodeURIComponent(user.id)}/role-mappings/realm`);
      return { id: user.id, username: user.username, fullName: [user.firstName, user.lastName].filter(Boolean).join(' '),
        email: user.email || '', department: user.attributes?.department?.[0] || '',
        role: roles.find((r: any) => csvCore.ROLES.includes(r.name))?.name || 'Employee',
        teams: teams.filter(t => t.members.includes(user.id)).map(t => ({ id: t.id, name: t.name })), enabled: user.enabled !== false };
    }));
    return { data: records, teams: teams.map(({ id, name, active }) => ({ id, name, active })) };
  }
  async getEmployee(admin: AdminCall, id: string): Promise<EmployeeRecord> {
    const user = await admin('/users/' + encodeURIComponent(id));
    const result = await this.listEmployees(admin, user.username);
    const record = result.data.find(item => item.id === id);
    if (!record) throw new NotFoundException('Không tìm thấy nhân viên.');
    return record;
  }
  async updateEmployee(admin: AdminCall, id: string, body: UpdateEmployee, actor?: string) {
    const user = await admin('/users/' + encodeURIComponent(id));
    const roles = await admin(`/users/${encodeURIComponent(id)}/role-mappings/realm`);
    const current = roles.filter((r: any) => csvCore.ROLES.includes(r.name));
    const role = await admin('/roles/' + encodeURIComponent(body.role));
    await admin('/users/' + encodeURIComponent(id), 'PUT', { ...user, ...csvCore.splitName(body.fullName), email: body.email, enabled: body.enabled,
      attributes: { ...user.attributes, department: [body.department] } });
    if (current.some((r: any) => r.name !== body.role)) await admin(`/users/${encodeURIComponent(id)}/role-mappings/realm`, 'DELETE', current);
    if (!current.some((r: any) => r.name === body.role)) await admin(`/users/${encodeURIComponent(id)}/role-mappings/realm`, 'POST', [role]);
    await this.db.pool.query('SELECT private.employee_import_roster($1,$2,$3::uuid[],$4::boolean)', [id, body.fullName, body.teams, body.role === 'Agent']);
    if (current.some((r: any) => r.name !== body.role) || !current.length) {
      try { await this.db.pool.query('SELECT private.notify_admins($1,$2,$3)', [`Vai trò tài khoản được đổi thành ${body.role}`, user.username, actor ?? null]); }
      catch { console.error('Account notification failed', { id }); }
    }
    return this.getEmployee(admin, id);
  }
  async disableEmployee(admin: AdminCall, id: string) {
    const user = await admin('/users/' + encodeURIComponent(id));
    await admin('/users/' + encodeURIComponent(id), 'PUT', { ...user, enabled: false });
    return this.getEmployee(admin, id);
  }
  async setTemporaryPassword(admin: AdminCall, id: string, requested?: string) {
    const password = requested || DEFAULT_RESET_PASSWORD;
    if (requested && !TEMPORARY_PASSWORD_PATTERN.test(password)) throw new BadRequestException('Mật khẩu tạm phải dài 12-128 ký tự ASCII không khoảng trắng.');
    const user = await admin('/users/' + encodeURIComponent(id));
    // Quản trị viên đã xác nhận người dùng nên bỏ bước xác minh email (môi trường chưa có SMTP sẽ kẹt ở đó);
    // vẫn bắt đổi mật khẩu ở lần đăng nhập tới.
    await admin('/users/' + encodeURIComponent(id), 'PUT', { ...user, emailVerified: true,
      requiredActions: [...new Set([...(user.requiredActions ?? []).filter((a: string) => a !== 'VERIFY_EMAIL'), 'UPDATE_PASSWORD'])] });
    try { await admin(`/users/${encodeURIComponent(id)}/reset-password`, 'PUT', { type: 'password', value: password, temporary: true }); }
    catch (error) {
      if (error instanceof ImportFailure && error.status === 400) {
        throw new BadRequestException('Mật khẩu tạm không đạt chính sách mật khẩu: tối thiểu 12 ký tự, không trùng tên đăng nhập hoặc email.');
      }
      throw error;
    }
    return { password };
  }

  private async process(client: PoolClient, job: ImportJob, apply: boolean) {
    try {
      const admin = directoryClient();
      const teams: Team[] = (await client.query('SELECT private.employee_import_teams() AS teams')).rows[0].teams;
      for (const row of job.report.rows) {
        if (row.errors.length) { row.status = 'failed'; continue; }
        // Revalidate against live identities at confirmation, not just the earlier preview.
        row.warnings = [];
        try { await prepareRow(row, admin, teams); }
        catch (error) { row.action = 'error'; row.status = 'failed'; row.errors.push(safeImportError(error)); }
        if (apply) await executeRow(row, admin, async current => {
          await client.query('SELECT private.employee_import_roster($1,$2,$3::uuid[],$4::boolean)', [current.userId, current.fullName, current.addTeams?.map(t => t.id) || [],current.role==='Agent']);
        }, () => this.save(client, job));
        else await this.save(client, job);
      }
      job.state = apply ? 'completed' : 'ready';
      await this.save(client, job);
      if (apply) await this.notifyImported(job);
    } catch {
      // Leave persisted intent intact if storage is unavailable; GET reconciles after the lock is released.
      console.error('Employee import interrupted', { id: job.id });
    } finally { await this.release(client); }
  }
}

@Controller('api/employee-imports')
@UseGuards(JwtGuard)
export class EmployeeImportController {
  constructor(private readonly imports: EmployeeImportService) {}
  private owner(request: AuthRequest) {
    if (!canImportEmployees(request.claims)) throw new ForbiddenException('Bạn chưa được cấp quyền nhập nhân viên.');
    return request.claims.sub;
  }
  private admin() { return directoryClient(); }
  private write(request: AuthRequest) {
    const roles = request.claims.realm_access.roles;
    if (!roles.includes('Admin') && !roles.includes('Manager') && !roles.includes(IMPORT_PERMISSION)) throw new ForbiddenException('Chỉ Admin, Manager hoặc quyền employee-import được ghi nhân viên.');
  }
  /** Người không phải Admin không được sửa/khóa/đặt mật khẩu tài khoản Admin hay trao vai trò Admin; không ai tự khóa mình. */
  private async guardTarget(request: AuthRequest, id: string, newRole?: string, selfDisable = false) {
    const roles = request.claims.realm_access.roles;
    if (selfDisable && id === request.claims.sub) throw new ForbiddenException('Không thể tự vô hiệu hóa tài khoản của chính mình.');
    if (roles.includes('Admin')) return;
    const targetRoles = await this.admin()(`/users/${encodeURIComponent(id)}/role-mappings/realm`);
    if (newRole === 'Admin' || (targetRoles as any[]).some(r => r.name === 'Admin')) throw new ForbiddenException('Chỉ Admin được quản lý tài khoản Admin.');
  }
  @Get('employees') @Header('Cache-Control', 'no-store')
  employees(@Req() request: AuthRequest, @Query('search') search = '') { this.owner(request); return this.imports.listEmployees(this.admin(), search); }
  @Get('employees/:id') @Header('Cache-Control', 'no-store')
  employee(@Req() request: AuthRequest, @Param('id') id: string) { this.owner(request); return this.imports.getEmployee(this.admin(), id); }
  @Patch('employees/:id') @Header('Cache-Control', 'no-store')
  async updateEmployee(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: UpdateEmployee) { this.owner(request); this.write(request); await this.guardTarget(request, id, body.role); return this.imports.updateEmployee(this.admin(), id, body, request.claims.sub); }
  @Delete('employees/:id') @Header('Cache-Control', 'no-store')
  async disableEmployee(@Req() request: AuthRequest, @Param('id') id: string) { this.owner(request); this.write(request); await this.guardTarget(request, id, undefined, true); return this.imports.disableEmployee(this.admin(), id); }
  @Post('employees/:id/temporary-password') @Header('Cache-Control', 'no-store')
  async temporaryPassword(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: SetTemporaryPassword) { this.owner(request); this.write(request); await this.guardTarget(request, id); return this.imports.setTemporaryPassword(this.admin(), id, body.password); }
  @Get() @Header('Cache-Control', 'no-store')
  history(@Req() request: AuthRequest) { return this.imports.history(this.owner(request)); }
  @Get(':id') @Header('Cache-Control', 'no-store')
  get(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string) { return this.imports.get(this.owner(request), id); }
  @Post('preview') @HttpCode(202) @Header('Cache-Control', 'no-store')
  preview(@Req() request: AuthRequest, @Body() body: PreviewEmployees) { return this.imports.preview(this.owner(request), body, importRolesFor(request.claims)); }
  @Post(':id/confirm') @HttpCode(202) @Header('Cache-Control', 'no-store')
  confirm(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: ConfirmEmployees) { return this.imports.confirm(this.owner(request), id, body.skip_invalid, importRolesFor(request.claims)); }
}
