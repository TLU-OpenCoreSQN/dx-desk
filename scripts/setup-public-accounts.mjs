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
// W6-06: tài khoản thử của bản Internet. Realm public không nhập tài khoản demo nào, nên bootstrap tạo
// mỗi vai trò một tài khoản với mật khẩu ngẫu nhiên riêng. Mật khẩu chỉ ghi vào tệp quyền 600 trong
// .local/ (đã ignore), không in ra log. Chạy lặp an toàn: tài khoản đã có thì giữ nguyên, kể cả mật khẩu.
import { randomBytes } from 'node:crypto';
import { mkdir, open } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { PUBLIC_TEST_ACCOUNTS, isPublic } from './accounts.mjs';
import { adminApi, DEPARTMENT_ATTRIBUTE } from './setup-directory.mjs';

export const PUBLIC_ACCOUNTS_FILE = '.local/tai-khoan-thu.csv';

/** 24 ký tự base64url (144 bit), vượt chính sách realm public (tối thiểu 12 ký tự). */
export const testPassword = () => randomBytes(18).toString('base64url');

export function accountRepresentation(username, account, password) {
  return {
    username, firstName: account.firstName, lastName: account.lastName, email: `${username}@dxdesk.local`,
    enabled: true, emailVerified: true, attributes: { [DEPARTMENT_ATTRIBUTE]: [account.department] },
    credentials: [{ type: 'password', value: password, temporary: false }],
  };
}

/**
 * Tạo tài khoản thử còn thiếu và gán vai trò realm. Cần chạy sau setupDepartments vì user profile
 * phải khai báo thuộc tính `department` trước khi Keycloak nhận giá trị đó.
 */
export async function setupPublicAccounts(root, env, { admin, password = testPassword, accounts = PUBLIC_TEST_ACCOUNTS } = {}) {
  if (!isPublic(env)) return { created: [] };
  admin ??= await adminApi(env);
  const path = resolve(root, PUBLIC_ACCOUNTS_FILE);
  const created = [];
  let file;
  try {
    for (const [username, account] of Object.entries(accounts)) {
      const [existing] = await admin('/users?exact=true&username=' + encodeURIComponent(username));
      if (existing) continue;
      if (!file) {
        await mkdir(dirname(path), { recursive: true });
        file = await open(path, 'a', 0o600);
        if ((await file.stat()).size === 0) await file.write('username,role,password\n');
      }
      const secret = password();
      await admin('/users', 'POST', accountRepresentation(username, account, secret));
      const [user] = await admin('/users?exact=true&username=' + encodeURIComponent(username));
      await admin('/users/' + user.id + '/role-mappings/realm', 'POST', [await admin('/roles/' + account.role)]);
      await file.write(`${username},${account.role},${secret}\n`);
      created.push(username);
    }
  } finally {
    await file?.close();
  }
  console.log(created.length
    ? `Keycloak: đã tạo ${created.length} tài khoản thử; mật khẩu ở ${PUBLIC_ACCOUNTS_FILE} (quyền 600), giao riêng rồi xóa tệp.`
    : 'Keycloak: tài khoản thử đã có sẵn, không đổi mật khẩu.');
  return { created };
}
