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

import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { CreatedRange, ListQuery, TICKET_PRIORITY_VALUES, TICKET_STATUS_VALUES } from './dto';

export class TicketListQuery extends CreatedRange {
  @IsOptional() @IsUUID() category_id?: string;
  @IsOptional() @IsIn(['my_open', 'team_unassigned', 'team_assigned', 'pending_approval']) queue?: string;
  @IsOptional() @IsIn(TICKET_STATUS_VALUES) status?: string;
  @IsOptional() @IsUUID() team_id?: string;
  @IsOptional() @IsUUID() assignee_id?: string;
  @IsOptional() @IsIn(['me']) assignee?: string;
  /** Tìm theo tiêu đề, mô tả, mã phiếu, người yêu cầu, người phụ trách hoặc nhóm (không phân biệt hoa thường). */
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  @IsOptional() @IsIn(TICKET_PRIORITY_VALUES) priority?: string;
  /** Chỉ phiếu đã quá hạn hoặc sắp quá hạn SLA (cùng quy ước với apps/web/src/lib/sla.ts). */
  @IsOptional() @IsIn(['breached', 'at_risk']) sla?: string;
  /** `newest` (mặc định): mới tạo trước. `sla_due`: việc gấp trước — quá hạn, sắp quá hạn, đang chạy, tạm dừng. */
  @IsOptional() @IsIn(['newest', 'sla_due']) sort?: string;
}
export class EmptyBody {}
export class ProcessEvent {
  @IsInt() @Min(1) @Max(1) schema_version!: number;
}
export class RosterMember {
  @IsUUID() team_id!: string;
  @IsUUID() user_id!: string;
  @IsString() @Length(1, 255) display_name!: string;
  @IsBoolean() active!: boolean;
  @IsOptional() @IsBoolean() agent_eligible?: boolean;
}
export class SyncRoster {
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => RosterMember)
  members!: RosterMember[];
}
