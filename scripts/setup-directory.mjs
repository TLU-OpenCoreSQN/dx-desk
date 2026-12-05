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
//
// W5-02: "đơn vị" của người dùng là thuộc tính Keycloak `department`, đi vào access token để
// PostgreSQL xác định quản lý trực tiếp (migration 018). Realm JSON chỉ được nhập khi volume
// Keycloak còn trống, nên script này đưa realm đang chạy về cùng cấu hình. Chạy lặp an toàn:
// không ghi đè đơn vị quản trị viên đã gán, không in mật khẩu hay token.
import { DEMO_ACCOUNTS, isPublic, keycloakAdminUrl, rosterAccounts, webPublicUrl } from './accounts.mjs';

export const DEPARTMENT_ATTRIBUTE = 'department';
export const DEPARTMENT_PATTERN = '^[a-z0-9]+(-[a-z0-9]+)*$';
/** Client cấp token mà PostgREST/API chấp nhận cho người dùng cuối. */
export const DEPARTMENT_CLIENTS = ['dxdesk-web', 'dxdesk-device'];
const departmentsOf = accounts => Object.fromEntries(Object.entries(accounts).map(([username, account]) => [username, account.department]));
/** Đơn vị giả lập của tài khoản demo; employee.b ở đơn vị khác để thấy phạm vi của Manager. */
export const DEMO_DEPARTMENTS = Object.freeze(departmentsOf(DEMO_ACCOUNTS));

/** Chỉ quản trị viên sửa được: người dùng tự đổi đơn vị là tự chọn người duyệt cho mình. */
export const departmentProfileAttribute = {
  name: DEPARTMENT_ATTRIBUTE, displayName: 'Đơn vị',
  validations: { length: { max: 63 }, pattern: { pattern: DEPARTMENT_PATTERN, 'error-message': 'Mã đơn vị chỉ gồm chữ thường, số và dấu gạch nối.' } },
  permissions: { view: ['admin', 'user'], edit: ['admin'] }, multivalued: false,
};
export const departmentMapper = {
  name: DEPARTMENT_ATTRIBUTE, protocol: 'openid-connect', protocolMapper: 'oidc-usermodel-attribute-mapper',
  config: { 'user.attribute': DEPARTMENT_ATTRIBUTE, 'claim.name': DEPARTMENT_ATTRIBUTE, 'jsonType.label': 'String',
    'access.token.claim': 'true', 'id.token.claim': 'false', 'userinfo.token.claim': 'false', multivalued: 'false' },
};

export const DEVICE_CLIENT_ID = 'dxdesk-device';
/**
 * W5-01: client công khai của ứng dụng 2 "Xin cấp thiết bị" (PKCE, không có secret). Token mang cùng
 * audience và claim vai trò CSDL như dxdesk-web để APISIX và PostgREST chấp nhận, nên RLS áp dụng y hệt.
 */
export function deviceClient(env = {}) {
  const gateway = webPublicUrl(env);
  // Cổng Vite dev chỉ có ở máy phát triển, không thêm vào realm của bản Internet.
  const dev = isPublic(env) ? [] : ['http://localhost:5174/thiet-bi/*'];
  return {
    clientId: DEVICE_CLIENT_ID, name: 'DX-Desk xin cấp thiết bị (ứng dụng 2)', enabled: true, protocol: 'openid-connect',
    publicClient: true, standardFlowEnabled: true, directAccessGrantsEnabled: false, implicitFlowEnabled: false,
    serviceAccountsEnabled: false,
    redirectUris: [gateway + '/thiet-bi/*', ...dev], webOrigins: ['+'],
    attributes: { 'pkce.code.challenge.method': 'S256', 'post.logout.redirect.uris': gateway + '/*' },
    protocolMappers: [
      { name: 'api-audience', protocol: 'openid-connect', protocolMapper: 'oidc-audience-mapper',
        config: { 'included.client.audience': 'dxdesk-api', 'access.token.claim': 'true', 'id.token.claim': 'false' } },
      { name: 'db-role', protocol: 'openid-connect', protocolMapper: 'oidc-hardcoded-claim-mapper',
        config: { 'claim.name': 'role', 'claim.value': 'authenticated', 'jsonType.label': 'String',
          'access.token.claim': 'true', 'id.token.claim': 'false', 'userinfo.token.claim': 'false' } },
      departmentMapper,
    ],
  };
}

/** Thêm thuộc tính vào user profile hiện có; trả null khi không phải đổi gì. */
export function withDepartment(profile) {
  const attributes = profile.attributes ?? [];
  const current = attributes.find(attribute => attribute.name === DEPARTMENT_ATTRIBUTE);
  if (current && JSON.stringify(current.permissions?.edit) === JSON.stringify(['admin'])) return null;
  return { ...profile, attributes: [...attributes.filter(attribute => attribute !== current), departmentProfileAttribute] };
}

export async function json(url, options = {}) {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw Object.assign(new Error(`Directory setup HTTP ${response.status}`), { status: response.status });
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export async function adminApi(env) {
  const base = keycloakAdminUrl(env);
  const token = await json(base + '/realms/master/protocol/openid-connect/token', { method: 'POST', body: new URLSearchParams({
    client_id: 'admin-cli', grant_type: 'password', username: env.KEYCLOAK_ADMIN, password: env.KEYCLOAK_ADMIN_PASSWORD,
  }) });
  const headers = { Authorization: 'Bearer ' + token.access_token, 'Content-Type': 'application/json' };
  return (path, method = 'GET', body) => json(base + '/admin/realms/' + env.KEYCLOAK_REALM + path,
    { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}

/** Tạo/cập nhật client ứng dụng 2. Realm mới không cài client Appsmith. */
export async function setupDeviceClient(env) {
  const admin = await adminApi(env);
  const client = deviceClient(env);
  const [existing] = await admin('/clients?clientId=' + DEVICE_CLIENT_ID);
  if (!existing) await admin('/clients', 'POST', client);
  else {
    const { protocolMappers, ...settings } = client;
    await admin('/clients/' + existing.id, 'PUT', { ...existing, ...settings });
    const mappers = await admin('/clients/' + existing.id + '/protocol-mappers/models');
    for (const mapper of protocolMappers) {
      const current = mappers.find(item => item.name === mapper.name);
      if (current) await admin('/clients/' + existing.id + '/protocol-mappers/models/' + current.id, 'PUT', { ...current, ...mapper });
      else await admin('/clients/' + existing.id + '/protocol-mappers/models', 'POST', mapper);
    }
  }
  console.log(`Keycloak client ${DEVICE_CLIENT_ID} ${existing ? 'updated' : 'created'}.`);
}

export async function setupDepartments(env, clients = DEPARTMENT_CLIENTS) {
  const admin = await adminApi(env);

  const profile = withDepartment(await admin('/users/profile'));
  if (profile) await admin('/users/profile', 'PUT', profile);

  for (const clientId of clients) {
    const [client] = await admin('/clients?clientId=' + encodeURIComponent(clientId));
    if (!client) continue;
    const mappers = await admin('/clients/' + client.id + '/protocol-mappers/models');
    const current = mappers.find(mapper => mapper.name === departmentMapper.name);
    if (current) await admin('/clients/' + client.id + '/protocol-mappers/models/' + current.id, 'PUT', { ...current, ...departmentMapper });
    else await admin('/clients/' + client.id + '/protocol-mappers/models', 'POST', departmentMapper);
  }

  let assigned = 0;
  for (const [username, department] of Object.entries(departmentsOf(rosterAccounts(env)))) {
    const [user] = await admin('/users?exact=true&username=' + encodeURIComponent(username));
    if (!user || user.attributes?.[DEPARTMENT_ATTRIBUTE]?.[0]) continue;
    await admin('/users/' + user.id, 'PUT', { ...user, attributes: { ...user.attributes, [DEPARTMENT_ATTRIBUTE]: [department] } });
    assigned++;
  }
  console.log(`Keycloak: thuộc tính đơn vị sẵn sàng (${assigned} tài khoản demo vừa được gán).`);
}
