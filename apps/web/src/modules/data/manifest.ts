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
import { ChartNoAxesCombined, Database } from 'lucide-react';
import type { ModuleManifest } from '../types';

const DataCatalogPage = lazy(() => import('./pages/DataCatalogPage').then((m) => ({ default: m.DataCatalogPage })));
const ManagerAnalyticsPage = lazy(() => import('./pages/ManagerAnalyticsPage').then((m) => ({ default: m.ManagerAnalyticsPage })));

export const dataModule: ModuleManifest = {
  id: 'data',
  name: 'Dữ liệu',
  icon: Database,
  access: 'public',
  pages: [
    { path: 'du-lieu', component: DataCatalogPage, access: 'public', nav: { label: 'Danh mục dữ liệu', icon: Database, order: 100, section: 'resources' } },
    { path: 'bao-cao', component: ManagerAnalyticsPage, access: 'Manager', nav: { label: 'Báo cáo vận hành', icon: ChartNoAxesCombined, order: 51 } },
  ],
};
