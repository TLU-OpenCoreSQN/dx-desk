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

import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { AssistantTurn } from '../modules/desk/AssistantTurn';

it.each(['complete', 'interrupted'] as const)('keeps internal processing steps out of %s turns, including saved history', (status) => {
  render(<MemoryRouter><ol><AssistantTurn busy={false} onDecide={vi.fn()} turn={{
    id: 'saved-turn', question: 'Cách dùng DX-Desk?', answer: 'Mở trang tạo phiếu hỗ trợ.', status,
    created_at: '2026-11-30T00:00:00Z', metadata: {
      steps: ['Đang tìm bài Wiki liên quan', 'Tạo phiếu'],
      sources: [{ title: 'Hướng dẫn VPN', url: 'https://wiki.example.test/en/ho-tro/vpn' }],
    },
  }} /></ol></MemoryRouter>);
  expect(screen.queryByText('Các bước xử lý')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Các bước gọi công cụ')).not.toBeInTheDocument();
  expect(screen.queryByText('Đang tìm bài Wiki liên quan')).not.toBeInTheDocument();
  expect(screen.getByText('Mở trang tạo phiếu hỗ trợ.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Hướng dẫn VPN' })).toBeInTheDocument();
});

it('opens the created ticket through the SPA router instead of a full page reload', () => {
  render(
    <MemoryRouter initialEntries={['/tro-ly']}>
      <Routes>
        <Route path="/tro-ly" element={<ol><AssistantTurn busy={false} onDecide={vi.fn()} turn={{
          id: 'turn-1', question: 'Tạo phiếu VPN giúp tôi.', answer: 'Đã tạo phiếu.', status: 'complete',
          created_at: '2026-11-26T00:00:00Z',
          metadata: { steps: [], sources: [], proposal: {
            id: 'proposal-1', label: 'Tạo phiếu', fields: { title: 'VPN' }, status: 'applied',
            result: { id: 'act-1', ticket_id: 'ticket-99' },
          } },
        }} /></ol>} />
        <Route path="/tickets/:id" element={<p>Trang phiếu ticket-99</p>} />
      </Routes>
    </MemoryRouter>,
  );
  const link = screen.getByRole('link', { name: 'Xem phiếu vừa tạo' });
  expect(link).toHaveAttribute('href', '/tickets/ticket-99');
  fireEvent.click(link);
  expect(screen.getByText('Trang phiếu ticket-99')).toBeInTheDocument();
});
