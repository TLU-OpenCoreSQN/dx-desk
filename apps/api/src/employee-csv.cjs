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

const DEPARTMENT_ATTRIBUTE = 'department';
const DEPARTMENT_PATTERN = '^[a-z0-9]+(-[a-z0-9]+)*$';
const COLUMNS = ['tai_khoan', 'ho_ten', 'email', 'vai_tro', 'nhom_xu_ly'];
/** Cột tùy chọn: mã đơn vị (thuộc tính `department`, W5-02) để Manager duyệt đề nghị của đơn vị mình. */
const OPTIONAL_COLUMNS = ['don_vi'];
const ROLES = ['Employee', 'Agent', 'Manager', 'Admin'];
/** Vai trò được đưa vào nhóm xử lý: cùng tập "staff" mà setup-automation đưa vào roster. */
const TEAM_ROLES = ['Agent', 'Manager'];
const ROSTER_BATCH = 100;
const USERNAME_PATTERN = /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/;
const EMAIL_PATTERN = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** CSV theo RFC 4180: dấu phẩy, ngoặc kép (""), xuống dòng CRLF/LF, bỏ BOM. Trả về [{ line, cells }]. */
function parseCsv(text) {
  const source = text.replace(/^﻿/, '');
  const records = [];
  let cells = [], cell = '', quoted = false, closed = false, line = 1, start = 1, touched = false;
  const push = () => {
    cells.push(cell);
    if (touched || cells.length > 1 || cell !== '') records.push({ line: start, cells });
    cells = []; cell = ''; touched = false; closed = false;
  };
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') { cell += '"'; index++; }
      else if (char === '"') { quoted = false; closed = true; }
      else { if (char === '\n') line++; cell += char; }
      continue;
    }
    if ((closed && ![',', '\n', '\r'].includes(char)) || (char === '"' && (cell !== '' || closed))) {
      throw new Error(`Dòng ${line}: dấu ngoặc kép hoặc dữ liệu sau ô có ngoặc kép không hợp lệ.`);
    }
    if (char === '"' && cell === '') { quoted = true; touched = true; }
    else if (char === ',') { cells.push(cell); cell = ''; touched = true; closed = false; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index++;
      push(); line++; start = line;
    } else cell += char;
  }
  if (quoted) throw new Error(`Dòng ${start}: thiếu dấu ngoặc kép đóng.`);
  push();
  return records;
}

/** Tách họ tên Việt Nam: họ là từ đầu (lastName), phần còn lại là tên (firstName). */
function splitName(fullName) {
  const words = fullName.trim().split(/\s+/);
  if (words.length === 1) return { firstName: words[0], lastName: words[0] };
  return { lastName: words[0], firstName: words.slice(1).join(' ') };
}

/** Đọc và kiểm tra tệp: lỗi định dạng, vai trò sai, tài khoản/email trùng trong tệp. Không cần mạng. */
function readEmployees(text) {
  const records = parseCsv(text);
  if (!records.length) throw new Error('Tệp CSV rỗng.');
  const header = records[0].cells.map(cell => cell.trim().toLowerCase());
  if (new Set(header).size !== header.length) throw new Error('Tiêu đề CSV có cột bị lặp.');
  const missing = COLUMNS.filter(column => !header.includes(column));
  if (missing.length) throw new Error(`Thiếu cột: ${missing.join(', ')}. Cần đúng tiêu đề: ${COLUMNS.join(',')}.`);
  const unknown = header.filter(column => !COLUMNS.includes(column) && !OPTIONAL_COLUMNS.includes(column));
  if (unknown.length) throw new Error(`Cột không được hỗ trợ: ${unknown.join(', ')}.`);
  const seenUsername = new Map(), seenEmail = new Map();
  const rows = records.slice(1).map(({ line, cells }) => {
    const value = column => (cells[header.indexOf(column)] ?? '').trim();
    const row = {
      line,
      username: value('tai_khoan').toLowerCase(),
      fullName: value('ho_ten').replace(/\s+/g, ' '),
      email: value('email').toLowerCase(),
      role: value('vai_tro'),
      teams: value('nhom_xu_ly').split(';').map(team => team.trim()).filter(Boolean),
      department: header.includes('don_vi') ? value('don_vi') : '',
      errors: [], warnings: [],
    };
    // Excel hay để thừa dấu phẩy cuối dòng: bỏ qua ô trống thừa, chỉ báo lỗi khi thiếu cột hoặc thừa dữ liệu.
    const extra = cells.slice(header.length).some(cell => cell.trim());
    if (cells.length < header.length || extra) row.errors.push(`có ${cells.length} cột, tiêu đề có ${header.length} cột`);
    if (!row.username) row.errors.push('thiếu tài khoản');
    else if (!USERNAME_PATTERN.test(row.username)) row.errors.push(`tài khoản "${row.username}" chỉ được gồm chữ thường không dấu, số, dấu chấm, gạch nối, gạch dưới (tối đa 64 ký tự)`);
    if (!row.fullName) row.errors.push('thiếu họ tên');
    else if (row.fullName.length > 255) row.errors.push('họ tên dài quá 255 ký tự');
    if (!row.email) row.errors.push('thiếu email');
    else if (!EMAIL_PATTERN.test(row.email)) row.errors.push(`email "${row.email}" không hợp lệ`);
    const role = ROLES.find(name => name.toLowerCase() === row.role.toLowerCase());
    if (!role) row.errors.push(`vai trò "${row.role}" không hợp lệ (chỉ ${ROLES.join(', ')})`);
    else row.role = role;
    if (row.teams.length && role && !TEAM_ROLES.includes(role)) row.errors.push(`vai trò ${role} không được đưa vào nhóm xử lý`);
    if (row.department && (row.department.length > 63 || !new RegExp(DEPARTMENT_PATTERN).test(row.department))) {
      row.errors.push(`mã đơn vị "${row.department}" chỉ gồm chữ thường, số và dấu gạch nối`);
    }
    if (row.username) {
      if (seenUsername.has(row.username)) row.errors.push(`tài khoản trùng với dòng ${seenUsername.get(row.username)}`);
      else seenUsername.set(row.username, line);
    }
    if (row.email) {
      if (seenEmail.has(row.email)) row.errors.push(`email trùng với dòng ${seenEmail.get(row.email)}`);
      else seenEmail.set(row.email, line);
    }
    return row;
  });
  if (!rows.length) throw new Error('Tệp CSV chỉ có dòng tiêu đề.');
  return rows;
}

/** Khớp tên nhóm (không phân biệt hoa thường) hoặc UUID với danh sách nhóm từ `/api/system/teams`. */
function resolveTeam(spec, teams) {
  const key = spec.toLowerCase();
  return teams.find(team => (UUID_PATTERN.test(spec) ? team.id.toLowerCase() === key : team.name.toLowerCase() === key));
}

/**
 * Lập kế hoạch cho từng dòng hợp lệ dựa trên thư mục người dùng hiện có. Không ghi gì.
 * `directory`: { findByUsername(name), findByEmail(email), realmRoles(id) }; `teams`: null nếu chưa tra được.
 */
async function planImport(rows, directory, teams) {
  for (const row of rows) {
    row.action = 'error';
    row.addRole = false; row.addTeams = []; row.setDepartment = false;
    if (teams) {
      row.teamRefs = [];
      for (const spec of row.teams) {
        const team = resolveTeam(spec, teams);
        if (!team) row.errors.push(`nhóm "${spec}" không tồn tại`);
        else if (!team.active) row.errors.push(`nhóm "${team.name}" đang ngừng hoạt động`);
        else if (!row.teamRefs.includes(team)) row.teamRefs.push(team);
      }
    }
    if (row.errors.length) continue;
    const user = await directory.findByUsername(row.username);
    const owner = await directory.findByEmail(row.email);
    if (owner && owner.username !== row.username) {
      row.errors.push(`email đã dùng cho tài khoản Keycloak khác "${owner.username}"`);
      continue;
    }
    if (!user) {
      row.action = 'create';
      row.addRole = true;
      row.setDepartment = Boolean(row.department);
      row.addTeams = row.teamRefs ?? [];
      continue;
    }
    row.userId = user.id;
    if ((user.email ?? '').toLowerCase() !== row.email) row.warnings.push(`Keycloak đang lưu email khác (${user.email || 'trống'}), không đổi`);
    const current = (await directory.realmRoles(user.id)).map(role => role.name).filter(name => ROLES.includes(name));
    const others = current.filter(name => name !== row.role);
    if (others.length) {
      row.errors.push(`tài khoản đã có vai trò ${others.join(', ')} trong Keycloak, script không tự đổi vai trò`);
      continue;
    }
    row.addRole = !current.includes(row.role);
    const existingDepartment = user.attributes?.[DEPARTMENT_ATTRIBUTE]?.[0];
    if (row.department && !existingDepartment) row.setDepartment = true;
    else if (row.department && existingDepartment !== row.department) {
      row.warnings.push(`đơn vị đang là "${existingDepartment}", không ghi đè`);
    }
    row.addTeams = (row.teamRefs ?? []).filter(team => !(team.members ?? []).includes(user.id));
    row.action = row.addRole || row.setDepartment || row.addTeams.length ? 'update' : 'skip';
  }
  return rows;
}


module.exports = { COLUMNS, OPTIONAL_COLUMNS, ROLES, TEAM_ROLES, ROSTER_BATCH, parseCsv, splitName, readEmployees, resolveTeam, planImport };
