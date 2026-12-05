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

import { lazy } from 'react';
import { Home, LayoutDashboard, Users } from 'lucide-react';
import type { ModuleManifest } from '../types';

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then(m => ({ default: m.NotificationsPage })));
const EmployeeImportPage = lazy(() => import('./pages/EmployeeImportPage').then(m => ({ default: m.EmployeeImportPage })));

export const coreModule: ModuleManifest = {
  id: 'core',
  name: 'Lõi',
  icon: LayoutDashboard,
  access: 'public',
  required: true,
  pages: [
    { path: '', component: HomePage, access: 'public', nav: { label: 'Trang chủ', icon: Home, order: 0 } },
    { path: 'thong-bao', component: NotificationsPage, access: 'authenticated', title: 'Thông báo' },
    { path: 'nhap-nhan-vien', component: EmployeeImportPage, access: 'authenticated', when: profile => profile?.employee_import_enabled === true,
      nav: { label: 'Nhập nhân viên', icon: Users, order: 60 } },
  ],
};
