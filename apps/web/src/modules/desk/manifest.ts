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
import { ClipboardList, Headset, Inbox, MessagesSquare, PlusCircle, ShieldCheck, Ticket } from 'lucide-react';
import type { ModuleManifest } from '../types';

const RequestManagementPage = lazy(() => import('./pages/RequestManagementPage').then((m) => ({ default: m.RequestManagementPage })));
const CreateTicketPage = lazy(() => import('./pages/CreateTicketPage').then((m) => ({ default: m.CreateTicketPage })));
const TicketDetailPage = lazy(() => import('./pages/TicketDetailPage').then((m) => ({ default: m.TicketDetailPage })));
const WorkQueuePage = lazy(() => import('./pages/WorkQueuePage').then((m) => ({ default: m.WorkQueuePage })));
const AssistantPage = lazy(() => import('./AssistantPage').then((m) => ({ default: m.AssistantPage })));
const SubmitRequestPage = lazy(() => import('./pages/SubmitRequestPage').then((m) => ({ default: m.SubmitRequestPage })));
const MyRequestsPage = lazy(() => import('./pages/MyRequestsPage').then((m) => ({ default: m.MyRequestsPage })));
const ManagerApprovalsPage = lazy(() => import('./pages/ManagerApprovalsPage').then((m) => ({ default: m.ManagerApprovalsPage })));

export const deskModule: ModuleManifest = {
  id: 'desk',
  name: 'Service Desk',
  icon: Headset,
  access: 'authenticated',
  pages: [
    // Một cửa vào cho mọi loại yêu cầu: chọn "Báo sự cố" (phiếu hỗ trợ) hoặc "Xin cấp thiết bị".
    { path: 'gui-yeu-cau', component: SubmitRequestPage, access: 'authenticated', nav: { label: 'Gửi yêu cầu', icon: PlusCircle, order: 18 } },
    // Phiếu hỗ trợ và yêu cầu thiết bị do chính người dùng gửi, trong một danh sách.
    { path: 'phieu-cua-toi', component: MyRequestsPage, access: 'authenticated', nav: { label: 'Phiếu của tôi', icon: Inbox, order: 19 } },
    // Danh sách toàn bộ phiếu theo quyền: chỉ hiện trên menu cho Agent/Manager; Employee dùng "Phiếu của tôi".
    { path: 'tickets', component: RequestManagementPage, access: 'authenticated', nav: { label: 'Danh sách phiếu', icon: Ticket, order: 20, access: 'Agent' } },
    { path: 'tickets/new', component: CreateTicketPage, access: 'authenticated', title: 'Tạo phiếu hỗ trợ', parent: 'gui-yeu-cau' },
    // W6-04: trợ lý AI chỉ hiện khi API bật trợ lý cho người dùng (`assistant_enabled` trong /api/me).
    {
      path: 'tro-ly',
      component: AssistantPage,
      access: 'Employee',
      when: (profile) => profile?.assistant_enabled === true,
      nav: { label: 'Trợ lý AI', icon: MessagesSquare, order: 22 },
    },
    { path: 'tickets/:id', component: TicketDetailPage, access: 'authenticated', title: 'Chi tiết phiếu' },
    { path: 'work-queue', component: WorkQueuePage, access: 'Agent', nav: { label: 'Bảng việc kỹ thuật viên', icon: ClipboardList, order: 40 } },
    { path: 'approvals', component: ManagerApprovalsPage, access: 'Manager', nav: { label: 'Phê duyệt phiếu', icon: ShieldCheck, order: 50 } },
  ],
};
