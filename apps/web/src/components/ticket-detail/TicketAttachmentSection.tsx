// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0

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
