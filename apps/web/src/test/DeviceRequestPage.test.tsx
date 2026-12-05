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
import { act, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DeviceRequestPage } from '../modules/devices/pages/DeviceRequestPage';
import * as apiService from '../services/api';
import { DeviceRequest } from '../types/api';

const mockDeviceRequests: DeviceRequest[] = [
  {
    id: 'dreq-001',
    requester_id: 'emp-1',
    device_type: 'laptop',
    reason: 'Cần máy tính xách tay phục vụ việc đi công tác tỉnh.',
    quantity: 1,
    status: 'pending',
    created_at: '2026-10-21T01:00:00Z',
  },
];

const emptyPage = { data: [] as DeviceRequest[], limit: 25, offset: 0 };

describe('DeviceRequestPage Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const renderComponent = () =>
    render(
      <MemoryRouter>
        <DeviceRequestPage />
      </MemoryRouter>
    );

  it('mở sẵn biểu mẫu khi vào từ "Gửi yêu cầu" (?tao=1)', async () => {
    vi.spyOn(apiService, 'getDeviceRequests').mockResolvedValue(emptyPage);
    render(
      <MemoryRouter initialEntries={['/device-requests?tao=1']}>
        <DeviceRequestPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'Đề xuất cấp thiết bị làm việc' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Đóng biểu mẫu' })).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(apiService.getDeviceRequests).toHaveBeenCalled());
  });

  it('renders device requests list from server', async () => {
    vi.spyOn(apiService, 'getDeviceRequests').mockResolvedValue({
      data: mockDeviceRequests,
      limit: 25,
      offset: 0,
    });

    renderComponent();

    // Mặc định (nhân viên): không có lối sang ứng dụng 2.
    expect(screen.queryByRole('link', { name: 'Mở ứng dụng cấp phát (tab mới)' })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Máy tính xách tay (Laptop)')).toBeInTheDocument();
      expect(
        screen.getByText('Cần máy tính xách tay phục vụ việc đi công tác tỉnh.')
      ).toBeInTheDocument();
      expect(screen.getByText('Chờ xử lý')).toBeInTheDocument();
    });
  });

  it('shows the app 2 workspace link only when asked for staff', async () => {
    vi.spyOn(apiService, 'getDeviceRequests').mockResolvedValue(emptyPage);
    render(
      <MemoryRouter>
        <DeviceRequestPage showDeviceAppLink />
      </MemoryRouter>
    );

    const workspace = screen.getByRole('link', { name: 'Mở ứng dụng cấp phát (tab mới)' });
    expect(workspace).toHaveAttribute('href', '/thiet-bi/');
    expect(workspace).toHaveAttribute('target', '_blank');
    expect(workspace).toHaveAttribute('rel', 'noopener noreferrer');
    await waitFor(() => expect(apiService.getDeviceRequests).toHaveBeenCalled());
  });

  it('validates minimum reason length and integer quantity', async () => {
    vi.spyOn(apiService, 'getDeviceRequests').mockResolvedValue(emptyPage);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText(/Chưa có yêu cầu cấp thiết bị nào/i)).toBeInTheDocument();
    });

    // Open form
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu ngay/i }));

    const reasonInput = screen.getByLabelText(/Lý do đề xuất/i);
    fireEvent.change(reasonInput, { target: { value: 'ngắn' } });

    const submitBtn = screen.getByRole('button', { name: /Gửi yêu cầu thiết bị/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Lý do yêu cầu quá ngắn \(tối thiểu 10 ký tự/i)
      ).toBeInTheDocument();
    });
  });

  it('links back to "Gửi yêu cầu" unless embedded in the staff list', async () => {
    vi.spyOn(apiService, 'getDeviceRequests').mockResolvedValue(emptyPage);
    const view = renderComponent();
    expect(screen.getByRole('link', { name: 'Về Gửi yêu cầu' })).toHaveAttribute('href', '/gui-yeu-cau');
    await waitFor(() => expect(apiService.getDeviceRequests).toHaveBeenCalled());
    view.unmount();
    render(<MemoryRouter><DeviceRequestPage embedded /></MemoryRouter>);
    expect(screen.queryByRole('link', { name: 'Về Gửi yêu cầu' })).not.toBeInTheDocument();
    await waitFor(() => expect(apiService.getDeviceRequests).toHaveBeenCalledTimes(2));
  });

  it('asks for a specific device name only for "Thiết bị khác" and sends it', async () => {
    vi.spyOn(apiService, 'getDeviceRequests').mockResolvedValue(emptyPage);
    const createSpy = vi.spyOn(apiService, 'createDeviceRequest').mockResolvedValue({
      id: 'dreq-other-1', requester_id: 'emp-1', device_type: 'other', device_name: 'Máy chiếu mini',
      reason: 'Cần trình chiếu khi họp với khách hàng tại phòng nhỏ.', quantity: 1, status: 'pending',
      created_at: '2026-10-21T02:00:00Z',
    });
    render(
      <MemoryRouter initialEntries={['/device-requests?tao=1']}>
        <DeviceRequestPage />
      </MemoryRouter>
    );
    expect(screen.queryByLabelText(/Tên thiết bị cụ thể/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /Thiết bị khác/i }));
    const nameInput = screen.getByLabelText(/Tên thiết bị cụ thể/i);
    fireEvent.change(screen.getByLabelText(/Lý do đề xuất/i), {
      target: { value: 'Cần trình chiếu khi họp với khách hàng tại phòng nhỏ.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu thiết bị/i }));
    expect(await screen.findByText('Nhập tên thiết bị cụ thể (tối thiểu 2 ký tự).')).toBeInTheDocument();
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(createSpy).not.toHaveBeenCalled();

    fireEvent.change(nameInput, { target: { value: '  Máy chiếu mini  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu thiết bị/i }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledWith({
      device_type: 'other',
      device_name: 'Máy chiếu mini',
      reason: 'Cần trình chiếu khi họp với khách hàng tại phòng nhỏ.',
      quantity: 1,
    }));
  });

  it('shows the specific name of an "other" device in the list', async () => {
    vi.spyOn(apiService, 'getDeviceRequests').mockResolvedValue({
      data: [{ ...mockDeviceRequests[0], device_type: 'other', device_name: 'Tai nghe chống ồn' }], limit: 25, offset: 0,
    });
    renderComponent();
    expect(await screen.findByRole('heading', { name: 'Thiết bị khác: Tai nghe chống ồn' })).toBeInTheDocument();
  });

  it('keeps previous-page navigation available on an empty last page', async () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({ ...mockDeviceRequests[0], id: `device-${i}` }));
    const request = vi.spyOn(apiService, 'getDeviceRequests').mockImplementation(async (_limit, offset) => ({
      data: offset === 0 ? rows : [], limit: 25, offset: offset ?? 0,
    }));
    renderComponent();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Trang sau' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Trang trước' })).toBeEnabled());
    // Trang rỗng không được hiển thị "Hiển thị từ 0 đến 0" hay nút "Trang sau" vô nghĩa
    expect(screen.queryByText(/Hiển thị từ/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Trang sau' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Trang trước' }));
    await waitFor(() => expect(request).toHaveBeenLastCalledWith(25, 0, expect.any(Object)));
  });

  it('submits valid device request without state or ownership fields', async () => {
    vi.spyOn(apiService, 'getDeviceRequests').mockResolvedValue(emptyPage);

    const createSpy = vi.spyOn(apiService, 'createDeviceRequest').mockResolvedValue({
      id: 'dreq-new-999',
      requester_id: 'emp-1',
      device_type: 'monitor',
      reason: 'Cần màn hình ngoài 27 inch để đọc tài liệu thiết kế hệ thống.',
      quantity: 2,
      status: 'pending',
      created_at: '2026-10-21T02:00:00Z',
    });

    renderComponent();

    // Open form
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu mới/i }));

    const typeRadio = screen.getByRole('radio', { name: /Màn hình máy tính/i });
    const quantityInput = screen.getByLabelText(/Số lượng/i);
    const reasonInput = screen.getByLabelText(/Lý do đề xuất/i);

    expect(screen.getAllByText(/Loại thiết bị/).length).toBeGreaterThan(0);

    fireEvent.click(typeRadio);
    fireEvent.change(quantityInput, { target: { value: '2' } });
    fireEvent.change(reasonInput, {
      target: { value: 'Cần màn hình ngoài 27 inch để đọc tài liệu thiết kế hệ thống.' },
    });

    const submitBtn = screen.getByRole('button', { name: /Gửi yêu cầu thiết bị/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        device_type: 'monitor',
        reason: 'Cần màn hình ngoài 27 inch để đọc tài liệu thiết kế hệ thống.',
        quantity: 2,
      });
      expect(
        screen.getByText(/Đã gửi yêu cầu cấp thiết bị thành công/i)
      ).toBeInTheDocument();
    });
  });

  it('does not render a zero-range counter or pagination on an empty list', async () => {
    vi.spyOn(apiService, 'getDeviceRequests').mockResolvedValue(emptyPage);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Chưa có yêu cầu cấp thiết bị nào')).toBeInTheDocument();
    });

    expect(screen.queryByText(/Hiển thị từ/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Trang sau' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Trang trước' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Gửi yêu cầu ngay/i })).toBeInTheDocument();
  });

  it('hides pagination when the request list fails to load', async () => {
    vi.spyOn(apiService, 'getDeviceRequests').mockRejectedValue(new Error('Mất kết nối máy chủ'));

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Không thể tải danh sách yêu cầu thiết bị')).toBeInTheDocument();
    });

    expect(screen.queryByText(/Hiển thị từ/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Trang sau' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Trang trước' })).not.toBeInTheDocument();
  });

  it('blocks submission and shows an inline error when quantity is out of range', async () => {
    vi.spyOn(apiService, 'getDeviceRequests').mockResolvedValue(emptyPage);
    const createSpy = vi.spyOn(apiService, 'createDeviceRequest');

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Chưa có yêu cầu cấp thiết bị nào')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu mới/i }));

    fireEvent.change(screen.getByLabelText(/Lý do đề xuất/i), {
      target: { value: 'Cần thêm màn hình phụ để làm việc với tài liệu thiết kế.' },
    });
    fireEvent.change(screen.getByLabelText(/Số lượng/i), { target: { value: '11' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu thiết bị/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Số lượng phải là số nguyên từ 1 đến 10.')
      ).toBeInTheDocument();
    });
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('ignores stale responses when reloading device requests', async () => {
    let resolveSlow!: (value: { data: DeviceRequest[]; limit: number; offset: number }) => void;
    vi.spyOn(apiService, 'getDeviceRequests')
      .mockImplementationOnce(() => new Promise((resolve) => { resolveSlow = resolve; }))
      .mockResolvedValueOnce({
        data: [{ ...mockDeviceRequests[0], id: 'dreq-fresh', reason: 'Yêu cầu mới nhất từ máy chủ.' }],
        limit: 25,
        offset: 0,
      });
    vi.spyOn(apiService, 'createDeviceRequest').mockResolvedValue({
      ...mockDeviceRequests[0],
      id: 'dreq-fresh',
      reason: 'Yêu cầu mới nhất từ máy chủ.',
    });

    renderComponent();

    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu mới/i }));
    fireEvent.change(screen.getByLabelText(/Lý do đề xuất/i), {
      target: { value: 'Yêu cầu mới nhất từ máy chủ.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu thiết bị/i }));

    await screen.findByText('Yêu cầu mới nhất từ máy chủ.');

    await act(async () => {
      resolveSlow({ data: [{ ...mockDeviceRequests[0], id: 'dreq-stale', reason: 'Dữ liệu cũ bị trễ.' }], limit: 25, offset: 0 });
    });

    expect(screen.getByText('Yêu cầu mới nhất từ máy chủ.')).toBeInTheDocument();
    expect(screen.queryByText('Dữ liệu cũ bị trễ.')).not.toBeInTheDocument();
  });
});
