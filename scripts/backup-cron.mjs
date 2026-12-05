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

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function backupCronSchedule(timeZone) {
  if (['UTC', 'Etc/UTC', 'Etc/GMT', 'GMT'].includes(timeZone)) return '0 20 * * *';
  if (['Asia/Ho_Chi_Minh', 'Asia/Saigon'].includes(timeZone)) return '0 3 * * *';
  throw new Error('Múi giờ cron phải là UTC hoặc Asia/Ho_Chi_Minh để sao lưu lúc 03:00 Việt Nam.');
}
const quote = value => {
  if (typeof value !== 'string' || !value.startsWith('/') || /[\r\n\0%]/.test(value))
    throw new Error('Đường dẫn cron phải tuyệt đối, không chứa ký tự điều khiển hoặc %.');
  return "'" + value.replaceAll("'", "'\\''") + "'";
};
export function renderBackupCrontab(previous, { root, log, timeZone, node = '/usr/bin/node' }) {
  if (/^\s*(?:CRON_TZ|TZ)\s*=/m.test(previous))
    throw new Error('Crontab có TZ/CRON_TZ riêng; đối chiếu múi giờ trước khi cài lịch backup.');
  const schedule = backupCronSchedule(timeZone);
  const command = `{ cd ${quote(root)} && ${quote(node)} scripts/dxdesk.mjs backup; } >> ${quote(log)} 2>&1`;
  const tag = 'DXDESK DAILY BACKUP ' + createHash('sha256').update(root).digest('hex').slice(0, 12);
  const begin = '# BEGIN ' + tag, end = '# END ' + tag;
  const lines = previous.split('\n'), kept = []; let skipping = false, found = false;
  for (const line of lines) {
    if (line === begin) {
      if (skipping || found) throw new Error('Khối cron DX-Desk bị trùng hoặc không hợp lệ; chưa ghi crontab.');
      found = true; skipping = true;
    } else if (line === end) {
      if (!skipping) throw new Error('Khối cron DX-Desk không hợp lệ; chưa ghi crontab.');
      skipping = false;
    } else if (!skipping) kept.push(line);
  }
  if (skipping) throw new Error('Khối cron DX-Desk thiếu dòng kết thúc; chưa ghi crontab.');
  // Do not silently install a second daily backup next to an unmanaged entry.
  if (kept.some(line => !line.trimStart().startsWith('#') && /scripts\/dxdesk\.mjs\s+backup\b/.test(line)))
    throw new Error('Đã có lịch backup DX-Desk ngoài khối quản lý; đối chiếu và bỏ lịch trùng trước khi cài.');
  const prefix = kept.join('\n').replace(/\n*$/, '');
  return (prefix ? prefix + '\n' : '') + begin + '\n' + schedule + ' ' + command + '\n' + end + '\n';
}

export function installBackupCron({ root, log, node = '/usr/bin/node', install = false, run = spawnSync }) {
  const options = { encoding: 'utf8', windowsHide: true, env: { ...process.env, LC_ALL: 'C' } };
  const zone = run('timedatectl', ['show', '-p', 'Timezone', '--value'], options);
  if (zone.error || zone.status !== 0) throw new Error('Không đọc được múi giờ hệ thống; chưa sửa crontab.');
  const old = run('crontab', ['-l'], options);
  if (old.error || (old.status !== 0 && !(old.status === 1 && /no crontab for /i.test(old.stderr))))
    throw new Error('Không đọc được crontab hiện tại; chưa ghi đè lịch.');
  const content = renderBackupCrontab(old.status === 0 ? old.stdout : '', { root, log, node, timeZone: zone.stdout.trim() });
  if (install) {
    const result = run('crontab', ['-'], { ...options, input: content });
    if (result.error || result.status !== 0) throw new Error('Không cài được crontab backup.');
    const saved = run('crontab', ['-l'], options);
    if (saved.error || saved.status !== 0 || saved.stdout.trimEnd() !== content.trimEnd())
      throw new Error('Crontab sau khi cài chưa khớp; kiểm tra crontab -l.');
  }
  return content;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.platform !== 'linux' || process.argv.slice(2).some(arg => arg !== '--install'))
      throw new Error('Chạy trên VM Linux: node scripts/backup-cron.mjs [--install]. Không có --install chỉ xem trước.');
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const install = process.argv.includes('--install');
    const content = installBackupCron({ root, log: resolve(homedir(), 'backup.log'), node: process.execPath, install });
    // Other cron entries may contain private arguments. Show only our own command.
    console.log(content.split('\n').find(line => line.includes('scripts/dxdesk.mjs backup')));
    console.log(install ? 'Đã cài lịch backup 03:00 Việt Nam cho user hiện tại; cần kiểm tra một lần backup thành công.'
      : 'Xem trước, chưa sửa crontab. Dùng --install để cài cho user hiện tại.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
