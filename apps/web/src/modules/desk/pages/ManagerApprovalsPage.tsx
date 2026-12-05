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

import { TicketQueueView } from '../../../components/common/TicketQueueView';
import { useSearchParams } from 'react-router-dom';
import { RequestKindTabs, type RequestKindFilter } from '../../../components/common/RequestKindTabs';
import { useModuleEnabled } from '../../ModuleContext';
import { DeviceApprovalsView } from '../../devices/pages/DeviceApprovalsView';

export function ManagerApprovalsPage() {
  const [params,setParams] = useSearchParams();
  const devicesEnabled = useModuleEnabled('devices');
  const raw = params.get('loai');
  const kind:RequestKindFilter = devicesEnabled && ['device','thiet-bi'].includes(raw ?? '') ? 'device'
    : raw === 'ticket' || !devicesEnabled ? 'ticket' : 'all';
  return <div className="mx-auto w-full max-w-[1440px] space-y-4">
    <header className="flex flex-wrap items-end justify-between gap-3 border-b border-edge pb-3">
      <div><h1 className="dx-page-title">Phê duyệt phiếu</h1>
        <p className="mt-0.5 text-sm text-content-muted">Xem nội dung và quyết định các yêu cầu đang chờ duyệt.</p></div>
      <RequestKindTabs value={kind} devicesEnabled={devicesEnabled} onChange={value => setParams(previous => {
        const next = new URLSearchParams(previous);if(value === 'all') next.delete('loai');else next.set('loai',value);
        next.delete('page');next.delete('device_page');next.delete('ticket');return next;
      })}/>
    </header>
    {kind !== 'device' && <TicketQueueView approvals embedded/>}
    {devicesEnabled && kind !== 'ticket' && <DeviceApprovalsView/>}
  </div>;
}
