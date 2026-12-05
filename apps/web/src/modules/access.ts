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

import type { UserProfile, UserRole } from '../types/api';
import type { ModuleAccess } from './types';

/** Hạng của từng mức truy cập; vai trò cao hơn bao hàm vai trò thấp hơn. */
// Admin toàn quyền: token web của Admin mang kèm Employee/Agent/Manager (parseTokenRoles); riêng trang 'Admin' chỉ Admin vào được.
const RANK: Record<ModuleAccess, number> = { public: 0, authenticated: 1, Employee: 2, Agent: 3, Manager: 4, Admin: 0 };

export interface Viewer {
  isAuthenticated: boolean;
  roles: readonly UserRole[];
  profile?: UserProfile | null;
}

/** Người xem có đạt mức truy cập tối thiểu không. Vai trò cao hơn bao hàm vai trò thấp hơn. */
export function canAccess(access: ModuleAccess, viewer: Viewer): boolean {
  if (access === 'public') return true;
  if (!viewer.isAuthenticated) return false;
  if (access === 'authenticated') return true;
  if (access === 'Admin') return viewer.roles.includes('Admin');
  return viewer.roles.some((role) => (RANK[role] ?? 0) >= RANK[access]);
}

/** Mức chặt hơn trong hai mức, dùng để gộp quyền của module với quyền của trang. */
export function strictestAccess(a: ModuleAccess, b: ModuleAccess): ModuleAccess {
  return RANK[a] >= RANK[b] ? a : b;
}
