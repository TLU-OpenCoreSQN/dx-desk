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
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext';
import { RequestKindTabs, type RequestKindFilter } from '../../../components/common/RequestKindTabs';
import { useModuleEnabled } from '../../ModuleContext';
import { TicketListPage } from './TicketListPage';
import { MyRequestsPage } from './MyRequestsPage';

const DeviceRequestPage = lazy(() => import('../../devices/pages/DeviceRequestPage').then(m => ({ default: m.DeviceRequestPage })));

/** Staff share one workspace; each list keeps its own API and database permissions. */
export function RequestManagementPage() {
  const { roles } = useAuth();
  const devicesEnabled = useModuleEnabled('devices');
  const [params, setParams] = useSearchParams();
  const isStaff = roles.includes('Agent') || roles.includes('Manager');
  const raw = params.get('loai');
  const kind: RequestKindFilter = devicesEnabled && ['thiet-bi','device'].includes(raw ?? '') ? 'device'
    : ['bao-loi','ticket'].includes(raw ?? '') || !devicesEnabled ? 'ticket' : 'all';

  if (!isStaff) return <Navigate to="/phieu-cua-toi" replace />;

  return <div className="mx-auto min-w-0 max-w-[1440px] space-y-3">
    <header className="flex flex-wrap items-end justify-between gap-3 border-b border-edge pb-3">
      <div><h1 className="dx-page-title">Danh sách phiếu</h1>
        <p className="mt-0.5 text-sm text-content-muted">Quản lý các phiếu bạn có quyền xem.</p></div>
      <RequestKindTabs value={kind} devicesEnabled={devicesEnabled} onChange={value => {
        const next = new URLSearchParams(params);
        if (value === 'all') next.delete('loai'); else next.set('loai',value);
        next.delete('tao'); next.delete('page'); setParams(next);
      }} />
    </header>
    {kind === 'device' ? <DeviceRequestPage embedded showDeviceAppLink /> : kind === 'ticket' ? <TicketListPage embedded /> : <MyRequestsPage staff embedded />}
  </div>;
}
