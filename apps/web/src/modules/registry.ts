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

import { matchPath } from 'react-router-dom';
import { canAccess, strictestAccess, type Viewer } from './access';
import { coreModule } from './core/manifest';
import { dataModule } from './data/manifest';
import { deskModule } from './desk/manifest';
import { devicesModule } from './devices/manifest';
import type { ModuleId, ModuleManifest, ModuleNavItem, ModulePage } from './types';

/** Sổ đăng ký module. Thêm module mới: tạo thư mục có manifest.ts rồi thêm vào đây. */
export const MODULES: readonly ModuleManifest[] = [coreModule, deskModule, devicesModule, dataModule];

export const MODULE_IDS: readonly ModuleId[] = MODULES.map((m) => m.id);

/** Module đang bật. Module `required` luôn bật; `enabled = null` nghĩa là bật hết. */
export function enabledModules(
  enabled: ReadonlySet<ModuleId> | null,
  modules: readonly ModuleManifest[] = MODULES,
): ModuleManifest[] {
  return modules.filter((m) => m.required || enabled === null || enabled.has(m.id));
}

export interface ModuleRoute extends ModulePage {
  moduleId: ModuleId;
}

/** Route của các module đang bật; `access` đã gộp với mức của module (lấy mức chặt hơn).
 *  Vai trò được kiểm ở bộ bảo vệ route, không ở đây, để liên kết sâu vẫn mở đúng trang
 *  khi phiên đăng nhập còn đang khôi phục. */
export function moduleRoutes(modules: readonly ModuleManifest[]): ModuleRoute[] {
  return modules.flatMap((m) =>
    m.pages.map((page) => ({ ...page, moduleId: m.id, access: strictestAccess(m.access, page.access) })),
  );
}

export interface Breadcrumb {
  label: string;
  to: string;
}

/** Breadcrumb của một đường dẫn, dựng từ trang của các module đang bật: mỗi đoạn tiền tố
 *  khớp một trang có tên (mục menu hoặc `title`) thành một mắt xích. Trang tĩnh ưu tiên
 *  hơn trang có tham số (`/tickets/new` trước `/tickets/:id`). */
function namedPages(modules: readonly ModuleManifest[]): ModulePage[] {
  return modules
    .flatMap((m) => m.pages)
    .filter((page) => page.path !== '' && (page.nav || page.title))
    .sort((a, b) => Number(a.path.includes(':')) - Number(b.path.includes(':')));
}

/** Trang cha (theo `parent`) của trang đang mở, nếu trang cha thuộc module đang bật. */
function parentPage(pathname: string, pages: readonly ModulePage[]): { leaf: ModulePage; parent: ModulePage } | null {
  const path = '/' + pathname.split('/').filter(Boolean).join('/');
  const leaf = pages.find((p) => matchPath({ path: '/' + p.path, end: true }, path));
  const parent = leaf?.parent ? pages.find((p) => p.path === leaf.parent) : undefined;
  return leaf && parent ? { leaf, parent } : null;
}

/** Đường dẫn mục Sidebar cần bôi khi đang ở trang con theo luồng (ví dụ `/gui-yeu-cau` khi ở `/tickets/new`). */
export function activeNavParent(pathname: string, modules: readonly ModuleManifest[]): string | null {
  const found = parentPage(pathname, namedPages(modules));
  return found ? '/' + found.parent.path : null;
}

export function breadcrumbsFor(pathname: string, modules: readonly ModuleManifest[], depth = 0): Breadcrumb[] {
  const pages = namedPages(modules);
  // Chặn vòng lặp nếu manifest khai báo parent trỏ vòng (a → b → a).
  const flow = depth < 5 ? parentPage(pathname, pages) : null;
  if (flow) {
    return [...breadcrumbsFor('/' + flow.parent.path, modules, depth + 1),
      { label: flow.leaf.title ?? flow.leaf.nav!.label, to: '/' + pathname.split('/').filter(Boolean).join('/') }];
  }
  const crumbs: Breadcrumb[] = [{ label: 'Trang chủ', to: '/' }];
  const segments = pathname.split('/').filter(Boolean);
  for (let i = 1; i <= segments.length; i += 1) {
    const prefix = '/' + segments.slice(0, i).join('/');
    const page = pages.find((p) => matchPath({ path: '/' + p.path, end: true }, prefix));
    if (page) crumbs.push({ label: page.title ?? page.nav!.label, to: prefix });
  }
  return crumbs;
}

export interface NavEntry extends ModuleNavItem {
  moduleId: ModuleId;
  to: string;
  external: boolean;
}

/** Mục Sidebar của các module đang bật mà người xem đủ quyền, theo `order`. */
export function navEntries(modules: readonly ModuleManifest[], viewer: Viewer): NavEntry[] {
  const entries: NavEntry[] = [];
  for (const m of modules) {
    if (!canAccess(m.access, viewer)) continue;
    for (const page of m.pages) {
      const navAccess = page.nav?.access ? strictestAccess(page.access, page.nav.access) : page.access;
      const hidden = page.nav?.hiddenWhenModules?.some(id => modules.some(module => module.id === id));
      if (page.nav && !hidden && canAccess(navAccess, viewer) && (page.when?.(viewer.profile ?? null) ?? true)) {
        entries.push({ ...page.nav, moduleId: m.id, to: page.nav.to ?? `/${page.path}`, external: false });
      }
    }
    for (const link of m.links ?? []) {
      if (canAccess(link.access, viewer)) {
        entries.push({ ...link.nav, moduleId: m.id, to: link.href, external: true });
      }
    }
  }
  return entries.sort((a, b) => a.order - b.order);
}
