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

import { Suspense } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ModuleProvider } from '../modules/ModuleContext';
import { RequestManagementPage } from '../modules/desk/pages/RequestManagementPage';
import { DeviceRequestRoute } from '../modules/devices/pages/DeviceRequestRoute';
import type { ModuleId } from '../modules/types';
import type { UserRole } from '../types/api';

const auth = vi.hoisted(() => ({ roles: ['Manager'] as UserRole[] }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../modules/desk/pages/MyRequestsPage', () => ({ MyRequestsPage: () => <p>Tất cả phiếu thử nghiệm</p> }));
vi.mock('../modules/desk/pages/TicketListPage', () => ({ TicketListPage: () => <p>Danh sách báo lỗi thử nghiệm</p> }));
vi.mock('../modules/devices/pages/DeviceRequestPage', () => ({
  DeviceRequestPage: ({ showDeviceAppLink = false }: { showDeviceAppLink?: boolean }) =>
    <p data-app-link={String(showDeviceAppLink)}>Danh sách thiết bị thử nghiệm</p>,
}));

function Navigation() {
  const location = useLocation(), navigate = useNavigate();
  return <><output aria-label="Đường dẫn">{location.pathname}{location.search}</output>
    <button onClick={() => navigate(-1)}>Quay lại</button></>;
}
function open(path = '/tickets', enabled: Set<ModuleId> | null = null) {
  return render(<MemoryRouter initialEntries={[path]}><ModuleProvider enabled={enabled}>
    <Navigation /><Suspense fallback={<p>Đang tải</p>}><Routes>
      <Route path="/tickets" element={<RequestManagementPage />} />
      <Route path="/device-requests" element={<DeviceRequestRoute />} />
      <Route path="/phieu-cua-toi" element={<p>Danh sách cá nhân</p>} />
    </Routes></Suspense>
  </ModuleProvider></MemoryRouter>);
}
beforeEach(() => { auth.roles = ['Manager']; });

it('switches staff lists, keeps ticket filters and restores the prior choice through browser history', async () => {
  open('/tickets?loai=ticket&q=VPN&priority=high&page=2');
  expect(screen.getByText('Danh sách báo lỗi thử nghiệm')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', {name:'Thiết bị'}));
  expect(await screen.findByText('Danh sách thiết bị thử nghiệm')).toBeInTheDocument();
  expect(screen.getByLabelText('Đường dẫn')).toHaveTextContent('loai=device&q=VPN&priority=high');
  fireEvent.click(screen.getByText('Quay lại'));
  expect(await screen.findByText('Danh sách báo lỗi thử nghiệm')).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Hỗ trợ'})).toHaveAttribute('aria-pressed','true');
});
it('opens the selected device list directly after a reload', async () => {
  open('/tickets?loai=thiet-bi');
  expect(await screen.findByText('Danh sách thiết bị thử nghiệm')).toHaveAttribute('data-app-link', 'true');
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Danh sách phiếu');
});
it.each(['Agent', 'Manager'] as const)('preserves old device form links for %s in the combined workspace', async role => {
  auth.roles = [role]; open('/device-requests?tao=1');
  expect(await screen.findByRole('button',{name:'Thiết bị'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByLabelText('Đường dẫn')).toHaveTextContent('/tickets?tao=1&loai=thiet-bi');
});
it('keeps employee submission links but sends employee staff-list links to the personal list', async () => {
  auth.roles = ['Employee'];
  const view = open('/device-requests?tao=1');
  // Nhân viên gửi và theo dõi trong portal, không được dẫn sang ứng dụng 2.
  expect(await screen.findByText('Danh sách thiết bị thử nghiệm')).toHaveAttribute('data-app-link', 'false');
  expect(screen.queryByRole('group',{name:'Lọc theo loại yêu cầu'})).not.toBeInTheDocument();
  view.unmount(); open('/tickets');
  expect(await screen.findByText('Danh sách cá nhân')).toBeInTheDocument();
});
it('does not expose a disabled device module and keeps devices usable when desk is disabled', async () => {
  const view = open('/tickets?loai=thiet-bi', new Set(['desk']));
  expect(screen.getByText('Danh sách báo lỗi thử nghiệm')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Thiết bị' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Tất cả' })).not.toBeInTheDocument();
  view.unmount(); open('/device-requests', new Set(['devices']));
  expect(await screen.findByText('Danh sách thiết bị thử nghiệm')).toHaveAttribute('data-app-link', 'true');
  expect(screen.getByLabelText('Đường dẫn')).toHaveTextContent('/device-requests');
});


it('opens all permitted requests by default with the same segmented buttons as personal requests', () => {
 open(); expect(screen.getByText('Tất cả phiếu thử nghiệm')).toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Tất cả'})).toHaveAttribute('aria-pressed','true');
});
