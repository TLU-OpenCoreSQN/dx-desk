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

import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { UserClaims } from './auth';
export const AGENT_MODES = ['confirm','assist','autonomous'] as const;
export type AgentMode = typeof AGENT_MODES[number];
export function agentMode(value: unknown, claims: UserClaims): AgentMode {
  if (typeof value!=='string' || !(AGENT_MODES as readonly string[]).includes(value)) throw new BadRequestException('Chế độ Agent không hợp lệ.');
  if (value==='assist' && !claims.realm_access.roles.some(role=>['Agent','Manager'].includes(role))) throw new ForbiddenException('Chế độ tự phản hồi/nhận phiếu chỉ dành cho kỹ thuật viên và quản lý.');
  return value as AgentMode;
}
export function mayAuto(mode: string, tool: string) {
  return mode==='autonomous' ? ['create_ticket','create_device_request','create_task','claim_ticket','reply_ticket','transition_ticket','assign_ticket','transition_device_request'].includes(tool)
    : mode==='assist' && ['claim_ticket','reply_ticket'].includes(tool);
}
