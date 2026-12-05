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

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adminApi } from './setup-directory.mjs';
import { loadEnv } from './import-nhan-vien.mjs';

export async function setupEmployeeImport(env, grantUser) {
  if (!env.EMPLOYEE_IMPORT_CLIENT_SECRET) throw new Error('Cần EMPLOYEE_IMPORT_CLIENT_SECRET trong .env (chuỗi ngẫu nhiên tối thiểu 32 ký tự).');
  if (env.EMPLOYEE_IMPORT_CLIENT_SECRET.length < 32) throw new Error('EMPLOYEE_IMPORT_CLIENT_SECRET cần ít nhất 32 ký tự.');
  const admin = await adminApi(env);
  const realmRoles = await admin('/roles');
  if (!realmRoles.some(r => r.name === 'Admin')) await admin('/roles', 'POST', { name: 'Admin', description: 'Quản trị viên toàn quyền: mọi quyền Employee/Agent/Manager và quản lý tài khoản, vai trò' });
  if (!realmRoles.some(r => r.name === 'employee-import')) await admin('/roles', 'POST', { name: 'employee-import', description: 'Provision employee accounts through DX-Desk' });
  const spec = { clientId: 'dxdesk-employee-import', enabled: true, protocol: 'openid-connect', publicClient: false,
    serviceAccountsEnabled: true, standardFlowEnabled: false, directAccessGrantsEnabled: false, implicitFlowEnabled: false,
    secret: env.EMPLOYEE_IMPORT_CLIENT_SECRET };
  let [client] = await admin('/clients?clientId=dxdesk-employee-import');
  if (!client) { await admin('/clients', 'POST', spec); [client] = await admin('/clients?clientId=dxdesk-employee-import'); }
  else await admin('/clients/' + client.id, 'PUT', { ...client, ...spec });
  const service = await admin('/clients/' + client.id + '/service-account-user');
  const [management] = await admin('/clients?clientId=realm-management');
  const roles = await admin('/clients/' + management.id + '/roles');
  const needed = ['query-users', 'view-users', 'manage-users', 'view-realm'];
  const grants = roles.filter(r => needed.includes(r.name));
  if (grants.length !== needed.length) throw new Error('Realm thiếu vai trò quản trị cần thiết.');
  await admin('/users/' + service.id + '/role-mappings/clients/' + management.id, 'POST', grants);
  if (grantUser) {
    const [user] = await admin('/users?exact=true&username=' + encodeURIComponent(grantUser));
    if (!user || user.username !== grantUser) throw new Error('Không tìm thấy tài khoản cần cấp quyền.');
    const current = await admin('/users/' + user.id + '/role-mappings/realm');
    if (!current.some(r => ['Employee', 'Agent', 'Manager', 'Admin'].includes(r.name))) throw new Error('Tài khoản phải có vai trò DX-Desk trước khi được cấp quyền nhập.');
    await admin('/users/' + user.id + '/role-mappings/realm', 'POST', [await admin('/roles/employee-import')]);
  }
  console.log('Employee import service configured. Configure Keycloak SMTP before importing new employees.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const env = await loadEnv();
    // loadEnv intentionally only forwards the original CLI's environment keys.
    if (process.env.EMPLOYEE_IMPORT_CLIENT_SECRET) env.EMPLOYEE_IMPORT_CLIENT_SECRET = process.env.EMPLOYEE_IMPORT_CLIENT_SECRET;
    const args = process.argv.slice(2);
    if (args.length && (args.length !== 2 || args[0] !== '--grant-user')) throw new Error('Usage: node scripts/setup-employee-import.mjs [--grant-user username]');
    await setupEmployeeImport(env, args[1]);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
