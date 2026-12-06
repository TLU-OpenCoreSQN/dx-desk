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

import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ValidationPipe } from '@nestjs/common';
import { canImportEmployees, importRolesFor, restrictImportRoles, directoryClient, parseImport, prepareRow, executeRow, publicJob, ImportFailure,
  EmployeeImportController, EmployeeImportService, PreviewEmployees, ConfirmEmployees, DEFAULT_RESET_PASSWORD, TEMPORARY_PASSWORD_PATTERN } from '../dist/employee-import.js';

const header = 'tai_khoan,ho_ten,email,vai_tro,nhom_xu_ly,don_vi\n';
const csv = header + 'nv.test,Nguyễn Văn Test,nv@example.com,Agent,IT Support,phong-it\n';
const id = '00000000-0000-4000-8000-000000000001';
const teamId = '30000000-0000-4000-8000-000000000001';
const teams = [{ id: teamId, name: 'IT Support', active: true, members: [] }];
function fakeDirectory(failure) {
  const calls = []; let user = null; let roles = [];
  const admin = async (path, method = 'GET', body) => {
    calls.push({ path, method, body: structuredClone(body) });
    if (failure) await failure(path, method, body);
    if (path === '/users' && method === 'POST') { user = { ...body, id }; return null; }
    if (path.startsWith('/users?')) return user ? [user] : [];
    if (path === `/users/${id}`) { if (method === 'PUT') { user = body; return null; } return user; }
    if (path === `/users/${id}/role-mappings/realm`) { if (method === 'POST') { roles = body; return null; } return roles; }
    if (path === '/roles/Agent') return { id: 'agent-role', name: 'Agent' };
    if (path.includes('execute-actions-email')) return null;
    throw new Error('Unexpected call: ' + path);
  };
  return { admin, calls, setUser(value, nextRoles = []) { user = value; roles = nextRoles; } };
}

test('staff can import employees; ordinary employees cannot call any import endpoint', () => {
  for (const role of ['Agent', 'Manager']) assert.equal(canImportEmployees({ realm_access: { roles: [role] } }), true);
  assert.equal(canImportEmployees({ realm_access: { roles: ['Employee'] } }), false);
  assert.equal(canImportEmployees({ realm_access: { roles: ['Employee', 'employee-import'] } }), true);
  const c = new EmployeeImportController({});
  const req = { claims: { sub: id, realm_access: { roles: ['Employee'] } } };
  for (const call of [() => c.history(req), () => c.get(req, id), () => c.preview(req, {}), () => c.confirm(req, id, {})]) {
    assert.throws(call, e => e.getStatus() === 403);
  }
});
test('staff import scope reaches preview and confirmation without letting technicians create managers', () => {
  const calls = [];
  const c = new EmployeeImportController({ preview: (...args) => calls.push(args), confirm: (...args) => calls.push(args) });
  const req = role => ({ claims: { sub: id, realm_access: { roles: [role] } } });
  c.preview(req('Agent'), { file_name: 'a.csv', csv });
  c.confirm(req('Agent'), id, { skip_invalid: true });
  assert.deepEqual(calls[0].at(-1), ['Employee']); assert.deepEqual(calls[1].at(-1), ['Employee']);
  for (const role of ['Employee', 'Agent', 'Manager']) assert.ok(importRolesFor(req('Manager').claims).includes(role));
  const rows = parseImport(header + 'new.manager,Manager,manager@example.com,Manager,,\nnew.employee,Employee,employee@example.com,Employee,,');
  restrictImportRoles(rows, importRolesFor(req('Agent').claims));
  assert.equal(rows[0].action, 'error'); assert.equal(rows[1].status, 'pending');
  assert.deepEqual(importRolesFor(req('Employee').claims), []);
});
test('CSV errors preserve line numbers; strict header, quotes, encoding, size and row limits', () => {
  assert.equal(parseImport(csv)[0].line, 2);
  for (const value of ['', header, header.replace('email', 'ho_ten'), header + 'a,"bad"text,e@x.com,Employee,,', csv + '\0', csv + '\uFFFD', 'a'.repeat(1024 * 1024 + 1),
    header + Array.from({length: 501}, (_, i) => `u${i},Name,e${i}@x.com,Employee,,`).join('\n')]) assert.throws(() => parseImport(value));
  const invalid = parseImport(header + 'same,Name,bad,Admin,Team,x\nsame,Name,bad,Employee,,');
  assert.equal(invalid.length, 2); assert.equal(invalid[1].line, 3);
  assert.ok(invalid[0].errors.some(e => e.includes('email')));
  assert.ok(invalid[1].errors.some(e => e.includes('trùng')));
});
test('DTO rejects unexpected keys and truthy string confirmation', async () => {
  const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
  await assert.rejects(pipe.transform({ skip_invalid: 'false' }, { type: 'body', metatype: ConfirmEmployees }));
  await assert.rejects(pipe.transform({ file_name: 'a.csv', csv, role: 'admin' }, { type: 'body', metatype: PreviewEmployees }));
});
test('preview does not write; complete execution saves steps and records accepted invitation separately', async () => {
  const d = fakeDirectory(); const [row] = parseImport(csv);
  await prepareRow(row, d.admin, teams);
  assert.equal(row.action, 'create'); assert.ok(d.calls.every(c => c.method === 'GET'));
  const snapshots = []; const roster = [];
  await executeRow(row, d.admin, async r => { roster.push(r.userId); }, async () => snapshots.push(structuredClone(row)));
  assert.equal(row.status, 'success'); assert.equal(row.userId, id);
  assert.deepEqual(roster, [id]); assert.ok(row.steps.every(s => s.status === 'success'));
  assert.match(row.steps.at(-1).message, /chưa xác nhận/);
  assert.equal(snapshots[0].steps[0].status, 'running');
  assert.equal(d.calls.find(c => c.path === '/users').body.credentials, undefined);
  const rerun = parseImport(csv)[0];
  d.setUser({ id, username: row.username, email: row.email, enabled: true, requiredActions: [], attributes: { department: ['phong-it'] } }, [{ name: 'Agent' }]);
  await prepareRow(rerun, d.admin, [{ ...teams[0], members: [id] }]);
  assert.equal(rerun.action, 'skip');
  const before = d.calls.length; await executeRow(rerun, d.admin, async () => assert.fail('roster'), async () => {});
  assert.equal(rerun.status, 'skipped'); assert.equal(d.calls.length, before);
});
test('role failure and roster failure are partial, stop dependent steps, and retain account identity', async () => {
  for (const at of ['role', 'teams']) {
    const d = fakeDirectory((path, method) => { if (at === 'role' && method === 'POST' && path.endsWith('/role-mappings/realm')) throw new ImportFailure('Không có quyền gán vai trò.'); });
    const row = parseImport(csv)[0]; await prepareRow(row, d.admin, teams);
    await executeRow(row, d.admin, async () => { if (at === 'teams') throw new ImportFailure('Nhóm đang ngừng hoạt động.'); }, async () => {});
    assert.equal(row.status, 'partial'); assert.equal(row.userId, id);
    assert.equal(row.steps.find(s => s.name === at).status, 'failed');
    assert.equal(row.steps.find(s => s.name === 'invitation').status, 'skipped');
    assert.ok(!d.calls.some(c => c.path.includes('execute-actions-email')));
  }
});
test('ambiguous account creation is unknown, never marked success or automatically retried', async () => {
  const d = fakeDirectory((path, method) => { if (path === '/users' && method === 'POST') throw new ImportFailure('Mất phản hồi', true); });
  const row = parseImport(csv)[0]; await prepareRow(row, d.admin, teams);
  await executeRow(row, d.admin, async () => assert.fail('roster'), async () => {});
  assert.equal(row.status, 'unknown'); assert.equal(row.steps[0].status, 'unknown');
  assert.equal(d.calls.filter(c => c.method === 'POST').length, 1);
});
test('invitation failure is visible even though account, role and roster succeeded', async () => {
  const d = fakeDirectory(path => { if (path.includes('execute-actions-email')) throw new ImportFailure('Chưa cấu hình SMTP.'); });
  const row = parseImport(csv)[0]; await prepareRow(row, d.admin, teams);
  await executeRow(row, d.admin, async () => {}, async () => {});
  assert.equal(row.status, 'partial'); assert.equal(row.steps.at(-1).status, 'failed'); assert.match(row.errors[0], /SMTP/);
  const retry = parseImport(csv)[0]; await prepareRow(retry, d.admin, [{ ...teams[0], members: [id] }]);
  assert.equal(retry.action, 'update'); assert.equal(retry.steps[0].status, 'skipped'); assert.equal(retry.steps.at(-1).status, 'pending');
});
test('inactive teams, conflicting roles, disabled accounts and email mismatch cannot be modified', async () => {
  for (const scenario of ['team', 'role', 'disabled', 'email']) {
    const d = fakeDirectory(); const row = parseImport(csv)[0];
    if (scenario !== 'team') d.setUser({ id, username: row.username, email: scenario === 'email' ? 'other@example.com' : row.email,
      enabled: scenario !== 'disabled' }, scenario === 'role' ? [{ name: 'Manager' }] : []);
    await prepareRow(row, d.admin, [{ ...teams[0], active: scenario !== 'team' }]);
    assert.equal(row.action, 'error', scenario); assert.equal(row.status, 'failed', scenario);
    assert.ok(d.calls.every(c => c.method === 'GET'));
  }
});
test('public summary counts each person once and strips backend plan internals and owner identity', () => {
  const rows = ['success', 'partial', 'failed', 'skipped', 'unknown', 'pending'].map(status => ({ ...parseImport(csv)[0], status, addRole: true, teamRefs: teams }));
  const result = publicJob({ id, owner_id: 'private-owner', state: 'completed', file_name: 'a.csv', report: { rows } });
  assert.deepEqual(result.summary, { total: 6, success: 1, partial: 1, failed: 1, skipped: 1, unknown: 1, pending: 1 });
  assert.equal(result.owner_id, undefined); assert.equal(result.rows[0].addRole, undefined); assert.equal(result.rows[0].teamRefs, undefined);
});
test('directory refreshes expiring token and sends client secret only to configured token endpoint', async () => {
  const requests = [];
  const admin = directoryClient({ EMPLOYEE_IMPORT_KEYCLOAK_URL: 'http://keycloak:8080', KEYCLOAK_REALM: 'dxdesk', EMPLOYEE_IMPORT_CLIENT_SECRET: 'test-only' }, async (url, options) => {
    requests.push({url,options});
    if (url.endsWith('/token')) return new Response(JSON.stringify({access_token:'token',expires_in:300}), {status:200});
    return new Response('[]', {status:200});
  });
  await admin('/users'); await admin('/roles');
  assert.equal(requests.length, 3); assert.match(requests[0].url, /\/realms\/dxdesk\/protocol\/openid-connect\/token$/);
  assert.equal(requests[0].options.body.get('grant_type'), 'client_credentials');
  assert.equal(requests[1].options.headers.Authorization, 'Bearer token'); assert.equal(requests[1].options.redirect, 'error');
  const bad = directoryClient({ EMPLOYEE_IMPORT_KEYCLOAK_URL: 'http://keycloak', EMPLOYEE_IMPORT_CLIENT_SECRET: 'secret' }, async () => new Response('secret internal error', {status:403}));
  await assert.rejects(bad('/users'), e => !e.message.includes('secret internal error'));
});

test('Admin role: only Admin may grant Admin; Manager/employee-import cannot escalate', () => {
  const claims = roles => ({ realm_access: { roles } });
  assert.ok(canImportEmployees(claims(['Admin'])));
  assert.deepEqual([...importRolesFor(claims(['Admin']))].sort(), ['Admin', 'Agent', 'Employee', 'Manager']);
  assert.deepEqual([...importRolesFor(claims(['Manager']))].sort(), ['Agent', 'Employee', 'Manager']);
  assert.deepEqual([...importRolesFor(claims(['Employee', 'employee-import']))].sort(), ['Agent', 'Employee', 'Manager']);
  assert.deepEqual([...importRolesFor(claims(['Agent']))], ['Employee']);
});

test('notification list query validates group and clamps paging', async () => {
  const { NotificationListQuery, NOTIFICATION_GROUPS } = await import('../dist/notifications.js');
  const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
  const ok = await pipe.transform({ group: 'sla', unread: '1', limit: '10' }, { type: 'query', metatype: NotificationListQuery });
  assert.equal(ok.group, 'sla'); assert.equal(ok.unread, true); assert.equal(ok.limit, 10);
  await assert.rejects(pipe.transform({ group: 'nope' }, { type: 'query', metatype: NotificationListQuery }));
  await assert.rejects(pipe.transform({ limit: '1000' }, { type: 'query', metatype: NotificationListQuery }));
  assert.deepEqual(Object.keys(NOTIFICATION_GROUPS), ['ticket', 'sla', 'device', 'account']);
});

test('default reset password meets the same 12-character rule as typed passwords (public realm length(12))', () => {
  assert.match(DEFAULT_RESET_PASSWORD, TEMPORARY_PASSWORD_PATTERN);
});

test('Keycloak password-policy rejection on reset becomes a clear 400, other failures pass through', async () => {
  const service = new EmployeeImportService({});
  const calls = [];
  const directory = failure => async (path, method = 'GET', body) => {
    calls.push({ path, method, body });
    if (path.endsWith('/reset-password')) throw failure;
    return method === 'GET' ? { id, username: 'nv.a', requiredActions: ['VERIFY_EMAIL'] } : null;
  };
  await assert.rejects(service.setTemporaryPassword(directory(new ImportFailure('Dịch vụ tài khoản từ chối dữ liệu.', false, 400)), id),
    e => e.getStatus() === 400 && /chính sách mật khẩu/.test(e.message));
  const reset = calls.find(c => c.path.endsWith('/reset-password'));
  assert.equal(reset.body.value, DEFAULT_RESET_PASSWORD);
  assert.equal(reset.body.temporary, true);
  const down = new ImportFailure('Không nhận được phản hồi từ dịch vụ tài khoản.', true, 503);
  await assert.rejects(service.setTemporaryPassword(directory(down), id), e => e === down);
});
