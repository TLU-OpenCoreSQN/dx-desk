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

import React from 'react';
import { AttachmentPanel } from '../common/AttachmentPanel';
import type { Ticket } from '../../types/api';

export interface TicketAttachmentSectionProps {
  ticketId: string;
  status: Ticket['status'];
}

export const TicketAttachmentSection: React.FC<TicketAttachmentSectionProps> = ({ ticketId, status }) => {
  return <AttachmentPanel ticketId={ticketId} canUpload={status !== 'closed' && status !== 'cancelled'} />;
};
