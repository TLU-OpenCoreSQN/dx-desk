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
import { AlertCircle } from 'lucide-react';

/** Class dùng chung cho ô nhập/select của form; `invalid` đổi viền sang màu lỗi. */
export const fieldClass = (invalid: boolean): string =>
  [
    'w-full min-h-[44px] md:min-h-10 rounded-md border bg-surface px-3 py-2 text-sm text-content',
    'transition-colors focus:bg-surface focus-visible:outline-none focus-visible:ring-2',
    invalid
      ? 'border-status-danger focus:border-status-danger focus-visible:ring-status-danger'
      : 'border-edge focus:border-primary focus-visible:ring-primary',
  ].join(' ');

/** Thông báo lỗi ngay dưới một trường; `id` khớp với `aria-describedby` của trường đó. */
export const FieldError: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => (
  <p
    id={id}
    aria-live="polite"
    className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-status-danger"
  >
    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    <span>{children}</span>
  </p>
);
