// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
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
