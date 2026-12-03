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
