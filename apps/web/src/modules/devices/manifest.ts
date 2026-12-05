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
import { Laptop } from 'lucide-react';
import type { ModuleManifest } from '../types';

const DeviceRequestRoute = lazy(() => import('./pages/DeviceRequestRoute').then((m) => ({ default: m.DeviceRequestRoute })));

export const devicesModule: ModuleManifest = {
  id: 'devices',
  name: 'Thiết bị',
  icon: Laptop,
  access: 'authenticated',
  pages: [
    // Nhân viên mở trang này từ "Gửi yêu cầu" (module desk): breadcrumb và Sidebar đi theo trang đó.
    { path: 'device-requests', component: DeviceRequestRoute, access: 'authenticated', title: 'Yêu cầu cấp thiết bị', parent: 'gui-yeu-cau',
      // Nhân viên vào trang này qua "Gửi yêu cầu" và theo dõi ở "Phiếu của tôi"; menu chỉ dành cho
      // Manager (duyệt theo đơn vị) và Agent (chuẩn bị, bàn giao).
      nav: { label: 'Yêu cầu thiết bị', icon: Laptop, order: 45, access: 'Agent', hiddenWhenModules: ['desk'] } },
  ],
};
