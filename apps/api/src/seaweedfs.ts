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
// Ghi một đối tượng nhị phân lên SeaweedFS filer (HTTP PUT) — ADR 0007 bước 3.
// Chỉ dùng global fetch của Node (không thêm dependency). Filer endpoint lấy từ
// biến môi trường SEAWEEDFS_ENDPOINT, đọc theo đúng kiểu required() như DATABASE_URL.
//
// Controller reserves pending metadata before PUT and compensates failed writes with DELETE.

import { required } from './config';

/** Bỏ slash cuối để nối key an toàn; gọi mỗi lần để test trỏ endpoint giả bằng env. */
export function seaweedfsEndpoint(): string {
  return required('SEAWEEDFS_ENDPOINT').replace(/\/+$/, '');
}

/**
 * PUT đối tượng `body` tại `objectKey` (do server sinh — KHÔNG chứa tên tệp do client gửi lên).
 * Trả về chính objectKey khi filer báo thành công; ném Error khi HTTP != 2xx (controller map 503).
 */
export async function putObject(
  objectKey: string,
  contentType: string,
  body: Buffer,
  timeoutMs = 15000,
  endpoint = seaweedfsEndpoint(),
): Promise<string> {
  const url = `${endpoint}/${objectKey.replace(/^\/+/, '')}`;
  // fetch yêu cầu BodyInit; Uint8Array là định dạng an toàn cho nhị phân (Buffer chỉ là
  // một Uint8Array nhưng kiểu DOM không nhận trực tiếp).
  const response = await fetch(url, {
    method: 'PUT',
    headers: { 'content-type': contentType },
    body: new Uint8Array(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`SeaweedFS upload failed: ${response.status}`);
  await response.body?.cancel();
  return objectKey;
}

/** Idempotent compensation: a missing object is already cleaned up. */
export async function deleteObject(
  objectKey: string, timeoutMs = 5000, endpoint = seaweedfsEndpoint(),
): Promise<void> {
  const response = await fetch(`${endpoint}/${objectKey.replace(/^\/+/, '')}`, {
    method: 'DELETE', signal: AbortSignal.timeout(timeoutMs),
  });
  await response.body?.cancel();
  if (!response.ok && response.status !== 404) throw new Error('SeaweedFS cleanup failed');
}
