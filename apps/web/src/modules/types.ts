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

import type { ComponentType, LazyExoticComponent } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { UserProfile, UserRole } from '../types/api';

/**
 * Mức truy cập tối thiểu của một module hoặc một mục trong module.
 * - `public`: ai cũng xem được, kể cả chưa đăng nhập.
 * - `authenticated`: chỉ cần đăng nhập, vai trò nào cũng được.
 * - Một vai trò Keycloak: cần vai trò đó hoặc vai trò cao hơn (Employee < Agent < Manager).
 */
export type ModuleAccess = 'public' | 'authenticated' | UserRole;

export type ModuleId = 'core' | 'desk' | 'devices' | 'data';

export interface ModuleNavItem {
  label: string;
  icon: LucideIcon;
  /** Thứ tự trên Sidebar, số nhỏ đứng trước. */
  order: number;
  /** Đường dẫn trên menu nếu khác `path` của trang. */
  to?: string;
  /** Nhóm trên Sidebar: `main` (mặc định) là luồng công việc; `resources` là trang tham
   *  khảo, hiện tách riêng ở cuối thanh bên. */
  section?: 'main' | 'resources';
  /** Mức truy cập để hiện mục menu, nếu chặt hơn mức của trang. Route vẫn theo `access` của trang,
   *  nên liên kết cũ không gãy; chỉ thanh bên gọn hơn với vai trò thấp. */
  access?: ModuleAccess;
  /** Hide a duplicate navigation entry when another enabled module hosts the same workspace. */
  hiddenWhenModules?: readonly ModuleId[];
}

/** Một trang của SPA, gắn vào router. */
export interface ModulePage {
  /** Đường dẫn tương đối với `/`, ví dụ `tickets/:id`; `''` là trang chủ. */
  path: string;
  component: LazyExoticComponent<ComponentType>;
  access: ModuleAccess;
  /** Tên trang trên breadcrumb khi trang không có mục menu (mặc định lấy `nav.label`). */
  title?: string;
  /** Trang cha theo luồng nghiệp vụ khi khác cha theo đường dẫn, ví dụ `tickets/new` mở từ `gui-yeu-cau`.
   *  Breadcrumb đi qua trang cha và Sidebar bôi mục của trang cha. Trang cha không bật thì bỏ qua. */
  parent?: string;
  /** Điều kiện bật thêm theo hồ sơ người dùng (ví dụ cờ `assistant_enabled` từ /api/me).
   *  Không đạt thì trang ẩn khỏi menu và route trả 404. */
  when?: (profile: UserProfile | null) => boolean;
  /** Có thì hiện trên Sidebar; trang chi tiết thường không có. */
  nav?: ModuleNavItem;
}

/** Liên kết ra ngoài SPA (tải trang thật), ví dụ ứng dụng 2 dưới `/thiet-bi/`. */
export interface ModuleExternalLink {
  href: string;
  access: ModuleAccess;
  nav: ModuleNavItem;
}

export interface ModuleManifest {
  id: ModuleId;
  name: string;
  icon: LucideIcon;
  /** Vai trò tối thiểu để thấy bất kỳ mục nào của module. */
  access: ModuleAccess;
  /** Module lõi không tắt được bằng cấu hình. */
  required?: boolean;
  pages: ModulePage[];
  links?: ModuleExternalLink[];
}
