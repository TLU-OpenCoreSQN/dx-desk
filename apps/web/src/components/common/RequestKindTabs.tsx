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

import type { MyRequestKind } from '../../types/api';
export type RequestKindFilter = MyRequestKind | 'all';

export function RequestKindTabs({value, onChange, devicesEnabled = true}: {
  value: RequestKindFilter; onChange: (value: RequestKindFilter) => void; devicesEnabled?: boolean;
}) {
  const options = [...(devicesEnabled ? [{value:'all',label:'Tất cả'}] : []), {value:'ticket',label:'Hỗ trợ'},
    ...(devicesEnabled ? [{value:'device',label:'Thiết bị'}] : [])] as const;
  return <div role="group" aria-label="Lọc theo loại yêu cầu" className="inline-flex rounded-md border border-edge bg-surface p-0.5">
    {options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value}
      onClick={() => onChange(option.value as RequestKindFilter)}
      className={`inline-flex min-h-[44px] items-center rounded-sm px-3 text-sm font-medium transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:min-h-9 ${
        value === option.value ? 'bg-primary text-white' : 'text-content-muted hover:bg-state-hover hover:text-content'}`}>
      {option.label}
    </button>)}
  </div>;
}
