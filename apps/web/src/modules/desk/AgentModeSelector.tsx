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

import { useState } from 'react';
import { Check, ChevronDown, Hand, ShieldCheck, Zap } from 'lucide-react';
import type { AgentMode } from './assistantApi';

const modes = [
  {value:'confirm',label:'Luôn xác nhận',description:'Bạn xác nhận trước mọi thao tác ghi.',Icon:Hand},
  {value:'assist',label:'Tự phản hồi/nhận phiếu',description:'Tự nhận phiếu và gửi phản hồi theo yêu cầu. Thao tác khác cần xác nhận.',Icon:ShieldCheck},
  {value:'autonomous',label:'Toàn quyền (Full access)',description:'Tự làm liên tiếp các thao tác được yêu cầu, không hỏi xác nhận lại. Phạm vi là quyền DX-Desk của tài khoản đang đăng nhập.',Icon:Zap},
] as const;
export const agentModeLabel=(mode:AgentMode,personal=false)=>personal&&mode==='autonomous'?'Toàn quyền (phiếu của tôi)':modes.find(item=>item.value===mode)!.label;

export function AgentModeSelector({value,disabled,onChange,personal=false}:{value:AgentMode;disabled:boolean;onChange:(mode:AgentMode)=>void;personal?:boolean}) {
  const [open,setOpen]=useState(false);
  const selected=modes.find(item=>item.value===value)!;
  return <div className="relative" onKeyDown={event=>{if(event.key==='Escape')setOpen(false);}}>
    <button type="button" aria-label={'Chế độ Agent: '+agentModeLabel(value,personal)} aria-expanded={open} disabled={disabled}
      onClick={()=>setOpen(!open)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-edge px-3 text-xs disabled:opacity-40">
      <selected.Icon size={15} aria-hidden="true" />{agentModeLabel(value,personal)}<ChevronDown size={13} aria-hidden="true" />
    </button>
    {open && <div role="radiogroup" aria-label="Chế độ Agent" className="absolute bottom-full left-0 z-20 mb-2 w-80 max-w-[calc(100vw-4rem)] rounded-lg border border-edge bg-surface p-1 shadow-raised"
      >
      {modes.filter(item=>!personal||item.value!=='assist').map(item=><button key={item.value} type="button" role="radio" aria-checked={value===item.value} disabled={disabled}
        onClick={()=>{setOpen(false);onChange(item.value);}}
        className="flex w-full items-start gap-2 rounded-md p-3 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary">
        <item.Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span className="flex-1"><span className="block text-xs font-semibold">{agentModeLabel(item.value,personal)}</span><span className="mt-1 block text-xs leading-5 text-content-muted">{personal&&item.value==='autonomous'?'Tra cứu, phản hồi phiếu và tạo phiếu/đề nghị thiết bị của chính bạn theo yêu cầu. Thiếu dữ kiện thì hỏi bổ sung.':item.description}</span></span>
        {value===item.value && <Check size={15} aria-hidden="true" />}
      </button>)}
      <p className="border-t border-edge px-3 py-2 text-xs text-content-muted">Chỉ dùng API DX-Desk theo quyền vai trò. Không truy cập máy tính hay Internet bên ngoài.</p>
    </div>}
  </div>;
}
