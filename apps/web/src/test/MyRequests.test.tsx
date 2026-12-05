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

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MyRequestsPage, requestTitle } from '../modules/desk/pages/MyRequestsPage';
import { SubmitRequestPage } from '../modules/desk/pages/SubmitRequestPage';
import { ModuleProvider } from '../modules/ModuleContext';
import type { ModuleId } from '../modules/types';
import { requestListHome } from '../lib/requestHome';
import * as apiService from '../services/api';
import type { MyRequestItem } from '../types/api';

const ticket: MyRequestItem = {
  kind: 'ticket', id: '11111111-aaaa-4000-8000-000000000001', status: 'in_progress',
  created_at: '2026-12-04T03:00:00Z', updated_at: '2026-12-04T04:00:00Z',
  title: 'Không vào được VPN', priority: 'high', category_name: 'Kết nối VPN', device_type: null, quantity: null,
};
const device: MyRequestItem = {
  kind: 'device', id: '22222222-bbbb-4000-8000-000000000002', status: 'pending',
  created_at: '2026-12-03T03:00:00Z', updated_at: '2026-12-03T03:00:00Z',
  title: null, priority: null, category_name: null, device_type: 'monitor', quantity: 2,
};

function renderAt(path: string, enabled: Set<ModuleId> | null = null) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ModuleProvider enabled={enabled}>
        <Routes>
          <Route path="/phieu-cua-toi" element={<MyRequestsPage />} />
          <Route path="/gui-yeu-cau" element={<SubmitRequestPage />} />
        </Routes>
      </ModuleProvider>
    </MemoryRouter>,
  );
}

describe('Phiếu của tôi', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('hiện chung phiếu hỗ trợ và yêu cầu thiết bị, mỗi dòng dẫn tới đúng trang', async () => {
    const spy = vi.spyOn(apiService, 'getMyRequests').mockResolvedValue({ data: [ticket, device], total: 2, limit: 25, offset: 0 });
    renderAt('/phieu-cua-toi');

    expect(await screen.findByRole('link', { name: 'Không vào được VPN' })).toHaveAttribute('href', `/tickets/${ticket.id}`);
    expect(screen.getByRole('link', { name: 'Màn hình × 2' })).toHaveAttribute('href', '/device-requests');
    expect(screen.getByText('Kết nối VPN')).toBeInTheDocument();
    expect(screen.getByText('Yêu cầu cấp thiết bị')).toBeInTheDocument();
    expect(screen.getByText('Chờ xử lý')).toBeInTheDocument();
    expect(screen.getByText('2 yêu cầu · Trang 1/1')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith(25, 0, undefined, expect.any(Object));
  });

  it('lọc theo loại gọi API với kind tương ứng', async () => {
    const spy = vi.spyOn(apiService, 'getMyRequests').mockResolvedValue({ data: [device], total: 1, limit: 25, offset: 0 });
    renderAt('/phieu-cua-toi');
    await screen.findByRole('link', { name: 'Màn hình × 2' });

    fireEvent.click(screen.getByRole('button', { name: 'Thiết bị' }));
    await waitFor(() => expect(spy).toHaveBeenLastCalledWith(25, 0, 'device', expect.any(Object)));
    expect(screen.getByRole('button', { name: 'Thiết bị' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('tắt module thiết bị thì chỉ còn phiếu hỗ trợ, không có bộ lọc loại', async () => {
    const spy = vi.spyOn(apiService, 'getMyRequests').mockResolvedValue({ data: [ticket], total: 1, limit: 25, offset: 0 });
    renderAt('/phieu-cua-toi', new Set<ModuleId>(['desk']));
    await screen.findByRole('link', { name: 'Không vào được VPN' });
    expect(spy).toHaveBeenCalledWith(25, 0, 'ticket', expect.any(Object));
    expect(screen.queryByRole('group', { name: 'Lọc theo loại yêu cầu' })).not.toBeInTheDocument();
  });

  it('chưa có yêu cầu nào thì mời gửi yêu cầu', async () => {
    vi.spyOn(apiService, 'getMyRequests').mockResolvedValue({ data: [], total: 0, limit: 25, offset: 0 });
    renderAt('/phieu-cua-toi');
    expect(await screen.findByText('Bạn chưa gửi yêu cầu nào')).toBeInTheDocument();
  });

  it('đặt tên dòng thiết bị theo loại và số lượng', () => {
    expect(requestTitle(device)).toBe('Màn hình × 2');
    expect(requestTitle({ ...device, quantity: 1, device_type: 'laptop' })).toBe('Laptop');
    expect(requestTitle({ ...device, quantity: 1, device_type: 'other', device_name: 'Máy chiếu mini' })).toBe('Thiết bị khác: Máy chiếu mini');
    expect(requestTitle(ticket)).toBe('Không vào được VPN');
  });
});

describe('Gửi yêu cầu', () => {
  it('cho chọn báo sự cố hoặc xin cấp thiết bị', () => {
    renderAt('/gui-yeu-cau');
    expect(screen.getByRole('link', { name: /Báo sự cố hoặc cần hỗ trợ/ })).toHaveAttribute('href', '/tickets/new');
    expect(screen.getByRole('link', { name: /Xin cấp thiết bị mới/ })).toHaveAttribute('href', '/device-requests?tao=1');
    expect(screen.getByText(/Thiết bị đang dùng bị hỏng/)).toBeInTheDocument();
  });

  it('tắt module thiết bị thì chỉ còn báo sự cố', () => {
    renderAt('/gui-yeu-cau', new Set<ModuleId>(['desk']));
    expect(screen.getByRole('link', { name: /Báo sự cố hoặc cần hỗ trợ/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Xin cấp thiết bị mới/ })).not.toBeInTheDocument();
  });
});

describe('Trang danh sách "nhà" theo vai trò', () => {
  it('Employee về Phiếu của tôi, Agent/Manager về Danh sách phiếu', () => {
    expect(requestListHome(['Employee']).to).toBe('/phieu-cua-toi');
    expect(requestListHome(['Agent']).to).toBe('/tickets');
    expect(requestListHome(['Employee', 'Manager']).to).toBe('/tickets');
  });
});
