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

import React, { Suspense, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { SkeletonPage } from '../common/Skeleton';
import { useAuth } from '../../contexts/AuthContext';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export const Layout: React.FC = () => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { isKeycloakOffline } = useAuth();

  return (
    <div className="min-h-screen bg-background text-content flex flex-col font-sans selection:bg-primary-tint selection:text-primary-text">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-overlay"
      >
        Bỏ qua điều hướng, tới nội dung chính
      </a>
      <Header
        onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
        isMobileNavOpen={mobileNavOpen}
      />

      {isKeycloakOffline && (
        <div
          role="alert"
          className="bg-status-warning-bg border-b border-status-warning-border text-status-warning px-4 py-2 text-xs font-medium text-center flex items-center justify-center gap-2 flex-wrap"
        >
          <AlertTriangle className="w-4 h-4 text-status-warning shrink-0" aria-hidden="true" />
          <span>Dịch vụ đăng nhập hiện không thể kết nối.</span>
          <button
            type="button"
            className="inline-flex items-center gap-1 font-semibold underline hover:text-content transition-colors ml-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-status-warning rounded-sm px-1"
            onClick={() => window.location.reload()}
          >
            <RefreshCw className="w-3 h-3" />
            <span>Thử kết nối lại</span>
          </button>
        </div>
      )}

      <div className="flex-1 flex w-full">
        <Sidebar isOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />

        <main
          className="dx-main flex-1 min-w-0 p-3 sm:p-4 lg:px-6 lg:py-4 focus-visible:outline-none"
          id="main-content"
          tabIndex={-1}
        >
          {/* Trang lazy chỉ thay vùng nội dung; header và sidebar giữ nguyên khi chờ tải. */}
          <Suspense fallback={<SkeletonPage />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
};
