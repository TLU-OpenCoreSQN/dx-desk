// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import {
  type ThemeMode,
  applyThemeMode,
  resolveThemeMode,
  storeThemeMode,
  subscribeThemeMode,
} from '../../lib/theme';

/**
 * Nút bật/tắt chế độ tối. Tên cố định "Chế độ tối" và aria-pressed báo trạng thái
 * (không đổi nhãn theo trạng thái, để trình đọc màn hình đọc nhất quán).
 */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const [mode, setMode] = useState<ThemeMode>(resolveThemeMode);
  const isDark = mode === 'dark';

  useEffect(() => { applyThemeMode(mode); }, [mode]);
  useEffect(() => subscribeThemeMode(setMode), []);

  const toggle = () => {
    const next: ThemeMode = isDark ? 'light' : 'dark';
    storeThemeMode(next);
    setMode(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isDark}
      aria-label="Chế độ tối"
      title={isDark ? 'Đang dùng chế độ tối. Bấm để chuyển sang chế độ sáng' : 'Đang dùng chế độ sáng. Bấm để chuyển sang chế độ tối'}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-content-muted transition-colors duration-150 hover:bg-state-hover hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none lg:h-9 lg:w-9 ${className}`}
    >
      {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}
