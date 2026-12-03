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

// Đặt lớp .dark trước lần vẽ đầu (tránh nháy nền trắng ở chế độ tối). Tệp tĩnh thay cho script nội tuyến
// để tương thích CSP 'self'. Cùng quy tắc với src/lib/theme.ts: sửa một bên thì sửa cả bên kia.
(function () {
  var mode = null;
  try {
    var raw = localStorage.getItem('dx-desk-theme');
    if (raw === 'dark' || raw === 'light') mode = raw;
    else if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && (parsed.mode === 'dark' || parsed.mode === 'light')) mode = parsed.mode;
    }
  } catch (error) {
    mode = null;
  }
  try {
    if (!mode && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) mode = 'dark';
  } catch (error) {
    mode = null;
  }
  if (mode === 'dark') document.documentElement.classList.add('dark');
})();
