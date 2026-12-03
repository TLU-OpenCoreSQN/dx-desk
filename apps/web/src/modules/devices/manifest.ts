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
import { ExternalLink, Laptop } from 'lucide-react';
import type { ModuleManifest } from '../types';

const DeviceRequestPage = lazy(() => import('./pages/DeviceRequestPage').then((m) => ({ default: m.DeviceRequestPage })));

export const devicesModule: ModuleManifest = {
  id: 'devices',
  name: 'Thiết bị',
  icon: Laptop,
  access: 'authenticated',
  pages: [
    { path: 'device-requests', component: DeviceRequestPage, access: 'authenticated', nav: { label: 'Yêu cầu cấp thiết bị', icon: Laptop, order: 30 } },
  ],
  // W5-01: ứng dụng 2 chạy riêng dưới /thiet-bi/ (cùng origin, dùng chung phiên Keycloak),
  // nên là liên kết tải trang thật chứ không phải route của SPA này.
  links: [
    { href: '/thiet-bi/', access: 'authenticated', nav: { label: 'Xin cấp thiết bị (ứng dụng 2)', icon: ExternalLink, order: 90 } },
  ],
};
