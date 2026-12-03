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

// Chế độ sáng/tối dùng chung cho DX-Desk và ứng dụng thiết bị (cùng origin nên cùng khóa lưu).
// Chỉ có hai chế độ; màu chủ đạo và kiểu giao diện cố định theo thiết kế doanh nghiệp.
// public/theme-init.js chạy cùng quy tắc trước lần vẽ đầu để không nháy nền trắng: sửa một bên thì sửa cả bên kia.

export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'dx-desk-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

/** Lựa chọn đã lưu, hoặc null nếu người dùng chưa chọn (khi đó theo hệ điều hành). */
export function readStoredMode(): ThemeMode | null {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light') return raw;
    if (!raw) return null;
    // Bản cũ lưu cả đối tượng tùy biến ({ mode, accent, ... }): chỉ còn giữ lại chế độ sáng/tối.
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const mode = (parsed as Record<string, unknown>).mode;
      if (mode === 'dark' || mode === 'light') return mode;
    }
  } catch {
    // Bộ nhớ bị chặn hoặc JSON hỏng: coi như chưa chọn.
  }
  return null;
}

export function systemPrefersDark(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;
  } catch {
    return false;
  }
}

export function resolveThemeMode(): ThemeMode {
  return readStoredMode() ?? (systemPrefersDark() ? 'dark' : 'light');
}

export function applyThemeMode(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', mode === 'dark');
}

export function storeThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ mode }));
  } catch {
    // Không lưu được (chế độ riêng tư, hết hạn mức): chế độ vẫn áp dụng cho phiên hiện tại.
  }
}

/** Theo dõi đổi chế độ của hệ điều hành (khi chưa chọn) và từ tab khác. Trả về hàm hủy. */
export function subscribeThemeMode(onChange: (mode: ThemeMode) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const media = typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null;
  const onSystem = () => { if (!readStoredMode()) onChange(resolveThemeMode()); };
  const onStorage = (event: StorageEvent) => { if (event.key === THEME_STORAGE_KEY || event.key === null) onChange(resolveThemeMode()); };
  media?.addEventListener?.('change', onSystem);
  window.addEventListener('storage', onStorage);
  return () => {
    media?.removeEventListener?.('change', onSystem);
    window.removeEventListener('storage', onStorage);
  };
}
