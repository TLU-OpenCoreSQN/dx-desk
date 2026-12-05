// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Tạo bộ tài khoản e2e.* cho kiểm thử giao diện. Chạy lặp an toàn: chỉ đụng tài khoản có tiền tố "e2e.",
// đặt lại mật khẩu về E2E_PASSWORD, bảo đảm vai trò, đơn vị và thành viên nhóm xử lý đúng danh sách.
// Dùng: E2E_PASSWORD=... node tools/testing/e2e/seed-accounts.mjs [--list]
import { adminApi } from '../../../scripts/setup-directory.mjs';
import { automationApi, loadEnv } from '../../../scripts/import-nhan-vien.mjs';

export const TEAMS = Object.freeze({
  network: '30000000-0000-4000-8000-000000000001',
  identity: '30000000-0000-4000-8000-000000000002',
  support: '30000000-0000-4000-8000-000000000003',
});
const E = 'Employee', A = 'Agent', M = 'Manager', AD = 'Admin';
// [username, họ, tên, vai trò (null = không có vai trò nghiệp vụ), đơn vị, nhóm xử lý, bật?]
export const ACCOUNTS = Object.freeze([
  ['e2e.emp.a', 'E2E', 'Nhân viên A', E, 'phong-hanh-chinh'],
  ['e2e.emp.b', 'E2E', 'Nhân viên B', E, 'phong-ke-toan'],
  ['e2e.emp.c', 'E2E', 'Nhân viên C', E, 'phong-cntt'],
  ['e2e.emp.d', 'E2E', 'Nhân viên D', E, 'phong-nhan-su'],
  ['e2e.emp.e', 'E2E', 'Nhân viên E', E, 'phong-hanh-chinh'],
  ['e2e.emp.f', 'E2E', 'Nhân viên F', E, 'phong-ke-toan'],
  ['e2e.net.1', 'E2E', 'Mạng 1', A, 'phong-cntt', ['network']],
  ['e2e.net.2', 'E2E', 'Mạng 2', A, 'phong-cntt', ['network']],
  ['e2e.idt.1', 'E2E', 'Danh tính 1', A, 'phong-cntt', ['identity']],
  ['e2e.idt.2', 'E2E', 'Danh tính 2', A, 'phong-cntt', ['identity']],
  ['e2e.sup.1', 'E2E', 'Hỗ trợ 1', A, 'phong-cntt', ['support']],
  ['e2e.sup.2', 'E2E', 'Hỗ trợ 2', A, 'phong-cntt', ['support']],
  ['e2e.sup.3', 'E2E', 'Hỗ trợ 3', A, 'phong-cntt', ['support']],
  ['e2e.agent.multi', 'E2E', 'Kỹ thuật đa nhóm', A, 'phong-cntt', ['network', 'support']],
  ['e2e.agent.noteam', 'E2E', 'Kỹ thuật không nhóm', A, 'phong-cntt', []],
  ['e2e.mgr.hc', 'E2E', 'Quản lý Hành chính', M, 'phong-hanh-chinh'],
  ['e2e.mgr.kt', 'E2E', 'Quản lý Kế toán', M, 'phong-ke-toan'],
  ['e2e.mgr.cntt', 'E2E', 'Quản lý CNTT', M, 'phong-cntt'],
  ['e2e.mgr.ns', 'E2E', 'Quản lý Nhân sự', M, 'phong-nhan-su'],
  ['e2e.admin.1', 'E2E', 'Quản trị 1', AD, 'phong-cntt'],
  ['e2e.admin.2', 'E2E', 'Quản trị 2', AD, 'phong-cntt'],
  ['e2e.noroles', 'E2E', 'Không vai trò', null, 'phong-cntt'],
  ['e2e.disabled', 'E2E', 'Đã vô hiệu', E, 'phong-cntt', [], false],
]);

if (process.argv.includes('--list')) {
  for (const [username, , , role, department, teams = []] of ACCOUNTS) console.log([username, role ?? '-', department, teams.join('+') || '-'].join('\t'));
  process.exit(0);
}

const password = process.env.E2E_PASSWORD?.trim();
if (!password || password.length < 8) throw new Error('E2E_PASSWORD (tối thiểu 8 ký tự) là bắt buộc, không có mặc định.');
const env = await loadEnv();
const admin = await adminApi(env);
const roles = new Map();
for (const name of [E, A, M, AD]) {
  let role = await admin('/roles/' + name).catch(() => null);
  if (!role) { await admin('/roles', 'POST', { name, description: name }); role = await admin('/roles/' + name); }
  roles.set(name, role);
}
const members = [];
let created = 0, updated = 0;
for (const [username, lastName, firstName, role, department, teams = [], enabled = true] of ACCOUNTS) {
  const body = { username, email: `${username}@dxdesk.local`, firstName, lastName, enabled, emailVerified: true, requiredActions: [],
    attributes: { department: [department] } };
  let [user] = await admin('/users?exact=true&username=' + encodeURIComponent(username));
  if (!user) { await admin('/users', 'POST', body); [user] = await admin('/users?exact=true&username=' + encodeURIComponent(username)); created++; }
  else { await admin('/users/' + user.id, 'PUT', { ...user, ...body, attributes: { ...user.attributes, ...body.attributes } }); updated++; }
  await admin(`/users/${user.id}/reset-password`, 'PUT', { type: 'password', value: password, temporary: false });
  const current = (await admin(`/users/${user.id}/role-mappings/realm`)).filter(r => roles.has(r.name));
  const stale = current.filter(r => r.name !== role);
  if (stale.length) await admin(`/users/${user.id}/role-mappings/realm`, 'DELETE', stale);
  if (role && !current.some(r => r.name === role)) await admin(`/users/${user.id}/role-mappings/realm`, 'POST', [roles.get(role)]);
  for (const team of teams) members.push({ team_id: TEAMS[team], user_id: user.id, display_name: username, active: true, agent_eligible: role === A });
}
const roster = (await automationApi(env)).roster;
let rostered = 0;
for (let i = 0; i < members.length; i += 100) rostered += (await roster(members.slice(i, i + 100))).updated ?? 0;
console.log(`Tài khoản e2e.*: tạo ${created}, cập nhật ${updated}; roster cập nhật ${rostered} dòng.`);
