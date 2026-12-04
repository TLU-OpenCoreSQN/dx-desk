// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0

import type { RequirementField } from '../types/api';

/**
 * Nhãn tiếng Việt của một trường biểu mẫu theo khai báo của danh mục.
 * Danh mục không còn khai báo trường đó (dữ liệu lịch sử) hoặc chưa tải được thì hiện đúng khóa lưu,
 * để người dùng vẫn thấy giá trị thay vì mất dòng.
 */
export function requestFieldLabel(fields: readonly RequirementField[] | null | undefined, key: string): string {
  return fields?.find((field) => field.key === key)?.label || key;
}
