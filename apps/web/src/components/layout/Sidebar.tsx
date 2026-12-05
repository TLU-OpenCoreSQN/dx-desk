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

import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useModules } from '../../modules/ModuleContext';
import { activeNavParent, navEntries, type NavEntry } from '../../modules/registry';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const { isAuthenticated, profile, roles } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Lock body scroll and handle keyboard shortcuts for mobile drawer
  useEffect(() => {
    if (!isOpen) return;

    // Body scroll lock
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const previous = document.activeElement as HTMLElement | null;
    const elements = () =>
      Array.from(dialog.current?.querySelectorAll<HTMLElement>('a,button') ?? []);
    elements()[0]?.focus();

    function handle(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key === 'Tab') {
        const items = elements();
        const first = items[0];
        const last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    document.addEventListener('keydown', handle);
    const desktop = window.matchMedia('(min-width: 768px)');
    const closeOnDesktop = () => {
      if (desktop.matches) closeRef.current();
    };
    desktop.addEventListener('change', closeOnDesktop);
    closeOnDesktop();

    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener('keydown', handle);
      desktop.removeEventListener('change', closeOnDesktop);
      previous?.focus();
    };
  }, [isOpen]);

  // W6-11: mục menu dựng từ sổ đăng ký module, lọc theo module bật và vai trò Keycloak.
  const { modules } = useModules();
  const entries = navEntries(modules, { isAuthenticated, roles, profile });
  // Trang con theo luồng (ví dụ biểu mẫu mở từ "Gửi yêu cầu") vẫn bôi mục cha trên Sidebar.
  const { pathname } = useLocation();
  const flowParent = activeNavParent(pathname, modules);
  const mainLinks = entries.filter((entry) => entry.section !== 'resources');
  const resourceLinks = entries.filter((entry) => entry.section === 'resources');
  const personalSet = new Set(['/', '/gui-yeu-cau', '/phieu-cua-toi', '/tro-ly']);
  const personalLinks = mainLinks.filter((entry) => personalSet.has(entry.to));
  const operationLinks = mainLinks.filter((entry) => !personalSet.has(entry.to));

  const renderContent = (isMobile = false) => {
    const isCompact = !isMobile && collapsed;

    const renderLink = ({ to, label, icon: Icon, external }: NavEntry) => external ? (
      <a
        key={to}
        href={to}
        target={to==='/thiet-bi/'?'_blank':undefined}
        rel={to==='/thiet-bi/'?'noopener noreferrer':undefined}
        title={isCompact ? label : undefined}
        aria-label={label}
        className={`group flex items-center gap-2.5 px-2.5 py-2 lg:py-1.5 rounded-md border-l-2 border-transparent text-sm font-medium transition-colors duration-150 min-h-[40px] lg:min-h-9 text-content-muted hover:bg-state-hover hover:text-content ${
          isCompact ? 'justify-center px-2' : ''
        }`}
      >
        <Icon size={17} aria-hidden="true" className="shrink-0" />
        {!isCompact && <span className="truncate">{label}</span>}
      </a>
    ) : (
      <NavLink
        key={to}
        to={to}
        end
        onClick={isMobile ? onClose : undefined}
        title={isCompact ? label : undefined}
        aria-label={label}
        className={({ isActive }) =>
          `group flex items-center gap-2.5 px-2.5 py-2 lg:py-1.5 rounded-md border-l-2 text-sm font-medium transition-colors duration-150 min-h-[40px] lg:min-h-9 ${
            isCompact ? 'justify-center px-2' : ''
          } ${
            isActive || to === flowParent
              ? 'border-primary bg-state-selected text-primary-ink font-semibold'
              : 'border-transparent text-content-muted hover:bg-state-hover hover:text-content'
          }`
        }
      >
        <Icon
          size={17}
          aria-hidden="true"
          className="shrink-0"
        />
        {!isCompact && <span className="truncate">{label}</span>}
      </NavLink>
    );

    return (
      <div className="dx-sidebar h-full bg-surface-sidebar flex flex-col text-content border-r border-edge select-none">
        {/* Section title / header */}
        <div className="px-3 py-2 border-b border-edge-subtle flex items-center justify-between min-h-[42px]">
          {!isCompact && (
            <p className="px-1 text-xs font-semibold text-content-subtle">
              Không gian làm việc
            </p>
          )}
          {!isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              title={collapsed ? 'Mở rộng thanh bên (240px)' : 'Thu gọn thanh bên (56px)'}
              className={`p-1.5 rounded-md text-content-muted hover:text-content hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors ${
                isCompact ? 'mx-auto' : ''
              }`}
            >
              {collapsed ? <ChevronRight size={16} aria-hidden="true" /> : <ChevronLeft size={16} aria-hidden="true" />}
            </button>
          )}
        </div>

        {/* Navigation items */}
        <nav
          className="px-2 py-2.5 flex-1 space-y-3"
          aria-label="Điều hướng chính"
          id={isMobile ? 'app-navigation' : undefined}
        >
          {personalLinks.length > 0 && (
            <div className="space-y-0.5">
              {!isCompact && operationLinks.length > 0 && (
                <p className="px-2.5 pb-1 text-xs font-semibold text-content-subtle">
                  Cá nhân & Hỗ trợ
                </p>
              )}
              {personalLinks.map(renderLink)}
            </div>
          )}
          {operationLinks.length > 0 && (
            <div className={`space-y-0.5 ${personalLinks.length > 0 ? 'pt-2.5 border-t border-edge-subtle' : ''}`}>
              {!isCompact && (
                <p className="px-2.5 pb-1 text-xs font-semibold text-content-subtle">
                  Vận hành & Quản lý
                </p>
              )}
              {operationLinks.map(renderLink)}
            </div>
          )}
        </nav>

        {/* Trang tham khảo (không thuộc luồng xử lý phiếu) tách thành nhóm riêng. */}
        {resourceLinks.length > 0 && (
          <nav
            className="space-y-1 px-2.5 pt-2 pb-2 border-t border-edge"
            aria-label="Tài nguyên"
          >
            {!isCompact && (
              <p className="px-3 pt-1 pb-1 text-xs font-semibold text-content-subtle">
                Tài nguyên
              </p>
            )}
            {resourceLinks.map(renderLink)}
          </nav>
        )}

      </div>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:block shrink-0 ${
          collapsed ? 'w-14' : 'w-60'
        }`}
        aria-label="Thanh điều hướng bên"
      >
        <div className="sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto">
          {renderContent(false)}
        </div>
      </aside>

      {/* Mobile Drawer with Backdrop */}
      {isOpen && (
        <div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng"
          className="fixed inset-0 z-40 md:hidden"
        >
          {/* Scrim backdrop */}
          <div
            onClick={onClose}
            aria-hidden="true"
            className="absolute inset-0 bg-slate-950/60 transition-opacity"
          />

          {/* Drawer container */}
          <div className="absolute inset-y-0 left-0 w-64 max-w-[85vw] shadow-overlay dx-drawer-panel">
            <button
              type="button"
              aria-label="Đóng menu"
              onClick={onClose}
              className="absolute right-2 top-2 p-2.5 text-content-muted hover:text-content hover:bg-surface-muted rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary z-10 min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors"
            >
              <X size={20} aria-hidden="true" />
            </button>
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
