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

/**
 * Trang danh sách "nhà" khi rời trang tạo/chi tiết phiếu: Agent/Manager về "Danh sách phiếu" (mọi phiếu
 * theo quyền), Employee về "Phiếu của tôi" (phiếu hỗ trợ và yêu cầu thiết bị của mình).
 */
export function requestListHome(roles: readonly string[]): { to: string; label: string } {
  const staff = roles.includes('Agent') || roles.includes('Manager');
  return staff ? { to: '/tickets', label: 'Về danh sách phiếu' } : { to: '/phieu-cua-toi', label: 'Về Phiếu của tôi' };
}
