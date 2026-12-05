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
// W6-06: which identities the bootstrap wires up, and where host-side scripts reach Keycloak.
// Local keeps the five demo accounts imported with the demo realm. Public imports a realm without
// users (scripts/render-public-realm.mjs) and creates only the test accounts below, each with its
// own random password written to a file that only the operator can read.

export const DEMO_ACCOUNTS = Object.freeze({
  'employee.a': { role: 'Employee', department: 'phong-hanh-chinh' },
  'employee.b': { role: 'Employee', department: 'phong-ke-toan' },
  'agent.1': { role: 'Agent', department: 'phong-cntt' },
  'agent.2': { role: 'Agent', department: 'phong-cntt' },
  'manager.1': { role: 'Manager', department: 'phong-hanh-chinh' },
});

/** Tài khoản thử cho bản Internet: một tài khoản mỗi vai trò; quản lý cùng đơn vị với nhân viên. */
export const PUBLIC_TEST_ACCOUNTS = Object.freeze({
  'giamkhao.nhanvien': { role: 'Employee', department: 'phong-hanh-chinh', firstName: 'Giám khảo', lastName: 'Nhân viên' },
  'giamkhao.kythuat': { role: 'Agent', department: 'phong-cntt', firstName: 'Giám khảo', lastName: 'Kỹ thuật' },
  'giamkhao.quanly': { role: 'Manager', department: 'phong-hanh-chinh', firstName: 'Giám khảo', lastName: 'Quản lý' },
});

export const isPublic = env => (env.DXDESK_DEPLOYMENT ?? 'local') === 'public';

/** Roster the bootstrap expects to exist in Keycloak for the current deployment mode. */
export const rosterAccounts = env => (isPublic(env) ? PUBLIC_TEST_ACCOUNTS : DEMO_ACCOUNTS);

/**
 * Base URL for host-side calls to Keycloak (Admin API, master realm, service tokens).
 * Local: the browser URL, which the preflight already restricts to loopback.
 * Public: the loopback port published by Compose, because the reverse proxy only exposes the
 * dxdesk realm and never `/admin` or the master realm. Tokens still carry the public issuer,
 * since KC_HOSTNAME fixes it regardless of the URL used to reach Keycloak.
 */
export function keycloakAdminUrl(env) {
  if (!isPublic(env)) return String(env.KEYCLOAK_PUBLIC_URL).replace(/\/+$/, '');
  return `http://127.0.0.1:${env.KEYCLOAK_PORT || '8080'}`;
}

/** Origin the browser uses for DX-Desk (APISIX), without trailing slash. */
export function webPublicUrl(env) {
  const value = isPublic(env) ? env.DXDESK_PUBLIC_URL : (env.DXDESK_PUBLIC_URL || `http://localhost:${env.APISIX_PORT || '9080'}`);
  if (!value) throw new Error('DXDESK_PUBLIC_URL is required in public mode.');
  return String(value).replace(/\/+$/, '');
}
