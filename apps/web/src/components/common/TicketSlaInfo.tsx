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

import { Ticket } from '../../types/api';

function dateLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('vi-VN');
}

export function TicketSlaInfo({ ticket }: { ticket: Ticket }) {
  const pausedMinutes = Math.floor(Number(ticket.sla_paused_ms || 0) / 60000);
  return (
    <div className="space-y-1 text-xs text-content-muted">
      <p>Hạn SLA ban đầu (chưa cộng thời gian tạm dừng): <span className="font-semibold text-content">{ticket.sla_due_at ? dateLabel(ticket.sla_due_at) : 'Chưa có hạn SLA'}</span></p>
      {ticket.waiting_since && <p>SLA đang tạm dừng từ {dateLabel(ticket.waiting_since)}.</p>}
      {pausedMinutes > 0 && <p>Thời gian đã tạm dừng: {pausedMinutes.toLocaleString('vi-VN')} phút.</p>}
      {ticket.sla_breached && <p className="font-semibold text-status-danger">Đã vi phạm SLA{ticket.sla_breached_at ? ` từ ${dateLabel(ticket.sla_breached_at)}` : ''}.</p>}
    </div>
  );
}
