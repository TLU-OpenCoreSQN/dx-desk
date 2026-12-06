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

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import * as auth from '../contexts/AuthContext';
import * as api from '../services/api';
import { ModuleProvider } from '../modules/ModuleContext';
import { Header } from '../components/layout/Header';

function mockSystemDark(matches: boolean) {
  const listeners = new Set<() => void>();
  const media = {
    matches,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_type: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_type: string, cb: () => void) => listeners.delete(cb),
  };
  vi.stubGlobal('matchMedia', vi.fn(() => media));
  return {
    change(next: boolean) {
      media.matches = next;
      listeners.forEach((cb) => cb());
    },
  };
}

function renderHeader() {
  return render(
    <MemoryRouter>
      <ModuleProvider enabled={null}>
        <Header onToggleMobileNav={() => {}} />
      </ModuleProvider>
    </MemoryRouter>,
  );
}

/** Chạy public/theme-init.js như trình duyệt chạy trong <head>. */
function runThemeInit() {
  const source = readFileSync(resolve(__dirname, '../../public/theme-init.js'), 'utf8');
  new Function(source)();
}

describe('enterprise corporate-blue theme with light/dark mode only', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    vi.spyOn(auth, 'useAuth').mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      isKeycloakOffline: false,
      roles: ['Employee'],
      username: 'nhan.vien',
      profile: { id: 'u-1', username: 'nhan.vien', roles: ['Employee'] },
      token: null,
      login: vi.fn(),
      logout: vi.fn(),
      refreshToken: vi.fn(),
      hasRole: () => true,
    } as unknown as ReturnType<typeof auth.useAuth>);
    vi.spyOn(api, 'getHealth').mockResolvedValue({
      status: 'ok',
      version: '1.0.0',
      time: '2026-11-28T00:00:00Z',
    } as unknown as Awaited<ReturnType<typeof api.getHealth>>);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
    document.documentElement.className = '';
  });

  it('offers only a dark-mode toggle (no accent/layout customiser) and persists the choice', async () => {
    mockSystemDark(false);
    renderHeader();

    expect(await screen.findByText(/Hoạt động/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tùy biến giao diện/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /Tùy biến giao diện/i })).not.toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: 'Chế độ tối' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement).not.toHaveClass('dark');
    expect(localStorage.length).toBe(0);

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveClass('dark');
    expect(JSON.parse(localStorage.getItem('dx-desk-theme') ?? '{}')).toEqual({ mode: 'dark' });

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement).not.toHaveClass('dark');
    expect(JSON.parse(localStorage.getItem('dx-desk-theme') ?? '{}')).toEqual({ mode: 'light' });

    // Chỉ lớp .dark; không gắn data-accent/data-theme lên <html>.
    expect(Array.from(document.documentElement.attributes).some((attr) => attr.name.startsWith('data-'))).toBe(false);
  });

  it('follows the OS preference until the user chooses, then keeps the choice', async () => {
    const system = mockSystemDark(true);
    renderHeader();
    const toggle = await screen.findByRole('button', { name: 'Chế độ tối' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveClass('dark');

    system.change(false);
    expect(await screen.findByRole('button', { name: 'Chế độ tối', pressed: false })).toBeInTheDocument();
    expect(document.documentElement).not.toHaveClass('dark');

    fireEvent.click(toggle);
    system.change(false);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveClass('dark');
  });

  it('honours the old customiser format, ignoring the other settings', async () => {
    mockSystemDark(false);
    localStorage.setItem('dx-desk-theme', JSON.stringify({ mode: 'dark', accent: 'violet', theme: 'classic', gridLines: true }));
    renderHeader();
    expect(await screen.findByRole('button', { name: 'Chế độ tối', pressed: true })).toBeInTheDocument();
    expect(document.documentElement).toHaveClass('dark');
    expect(document.documentElement).not.toHaveAttribute('data-accent');
  });

  it('theme-init.js applies the same rules before React mounts', () => {
    mockSystemDark(false);
    runThemeInit();
    expect(document.documentElement).not.toHaveClass('dark');

    localStorage.setItem('dx-desk-theme', 'dark');
    runThemeInit();
    expect(document.documentElement).toHaveClass('dark');

    document.documentElement.className = '';
    localStorage.setItem('dx-desk-theme', JSON.stringify({ mode: 'dark', accent: 'violet' }));
    runThemeInit();
    expect(document.documentElement).toHaveClass('dark');

    document.documentElement.className = '';
    localStorage.setItem('dx-desk-theme', '{hỏng');
    mockSystemDark(true);
    runThemeInit();
    expect(document.documentElement).toHaveClass('dark');

    document.documentElement.className = '';
    localStorage.setItem('dx-desk-theme', JSON.stringify({ mode: 'light' }));
    runThemeInit();
    expect(document.documentElement).not.toHaveClass('dark');

    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8');
    expect(html.indexOf('/theme-init.js')).toBeGreaterThan(-1);
    expect(html.indexOf('/theme-init.js')).toBeLessThan(html.indexOf('</head>'));
  });

  it('defines light and dark corporate-blue tokens and a fixed flat shell', () => {
    const shell = readFileSync(resolve(__dirname, '../index.css'), 'utf8');
    const tokens = readFileSync(resolve(__dirname, '../styles/tokens.css'), 'utf8');
    const css = shell + tokens;

    expect(shell).toContain('@import "./styles/tokens.css";');

    expect(css).toContain('color-scheme: light;');
    expect(css).toContain('--color-background: #f8fafc;');
    expect(css).toContain('--color-surface: #ffffff;');
    expect(css).toContain('--color-content: #0f172a;');
    expect(css).toContain('--color-primary: #1d4ed8;');
    expect(css).toContain('.dx-app-header {');
    expect(css).toContain('.dx-main {');

    const dark = tokens.slice(tokens.indexOf(':root.dark {'));
    expect(tokens).toContain(':root.dark {');
    expect(dark).toContain('color-scheme: dark;');
    expect(dark).toContain('--color-background: #0b0f17;');
    expect(dark).toContain('--color-content: #f1f5f9;');
    expect(dark).toContain('--color-primary-ink:');
    expect(dark).toContain('--color-on-status: #0b0f17;');

    // Bề mặt phẳng: header nền đặc, không blur, không đổ bóng đại trà lên section/form/article.
    expect(css).not.toContain('backdrop-filter');
    expect(css).not.toContain('.dx-main :is(');
    expect(css).not.toContain('surface-warm');
    expect(css).not.toContain('#e4e3e0');
    expect(css).not.toMatch(/animation:[^;]*infinite/);
    expect(shell).toContain('scroll-padding-top: 3.5rem;');
    // Không còn bộ chọn tùy biến màu/kiểu giao diện.
    expect(css).not.toMatch(/\[data-(?!numeric\b)/);
    expect(css).not.toMatch(/data-accent|data-theme/);
  });
});
