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

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { AssistantTurn } from '../modules/desk/AssistantTurn';
import type {Proposal} from '../modules/desk/assistantApi';
import {visibleAnswer} from '../modules/desk/assistantText';

it('shows an automatic device request as pending approval with a Vietnamese receipt and device screen link',()=>{
  render(<MemoryRouter><ol><AssistantTurn busy={false} currentMode="autonomous" onDecide={vi.fn()} turn={{id:'device-create',question:'Xin cấp một chuột.',answer:'Đề nghị đã được gửi, chờ quản lý duyệt.',status:'complete',created_at:'2026-12-05T00:00:00Z',metadata:{steps:[],sources:[],proposal:{id:'create',tool:'create_device_request',label:'Tạo đề nghị cấp thiết bị',fields:{device_type:'mouse',quantity:'1',reason:'Chuột cũ đã hỏng cần thay.'},status:'applied',execution:'automatic',result:{id:'create',ticket_id:null,resource_id:'device',resource_type:'device_request',action:'create_device_request',approval_mode:'autonomous'}}}}}/></ol></MemoryRouter>);
  expect(screen.getByRole('region',{name:'Hành động Agent đã thực hiện'})).toHaveTextContent('Đã tạo đề nghị cấp thiết bị, đang chờ quản lý phê duyệt.');
  expect(screen.getByRole('link',{name:'Xem yêu cầu thiết bị'})).toHaveAttribute('href','/device-requests');
  expect(screen.queryByRole('button',{name:'Xác nhận'})).not.toBeInTheDocument();
  expect(document.body.textContent).not.toContain('resource_id');
});

it('uses the verified ticket ID instead of the internal action ID in a saved answer',()=>{
  expect(visibleAnswer({id:'turn',question:'Tạo phiếu',answer:'Mã phiếu: action-id',status:'complete',created_at:'2026-12-05T00:00:00Z',metadata:{steps:[],sources:[],actions:[{id:'action-id',label:'Tạo phiếu',fields:{},status:'applied',result:{id:'action-id',ticket_id:'ticket-id'}}]}})).toBe('Mã phiếu: ticket-id');
});

it('shows needs-input as a Vietnamese state after reopening the conversation',()=>{
  render(<MemoryRouter><ol><AssistantTurn busy={false} onDecide={vi.fn()} turn={{id:'input',question:'Thay chuột giúp tôi.',answer:'Bạn cho mình mã thiết bị và vị trí làm việc nhé.',status:'complete',created_at:'2026-12-05T00:00:00Z',metadata:{steps:[],sources:[],work:{status:'needs_input'}}}}/></ol></MemoryRouter>);
  expect(screen.getByText('Cần bổ sung thông tin')).toHaveAttribute('role','status');
  expect(screen.getByText('Bạn cho mình mã thiết bị và vị trí làm việc nhé.')).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Xác nhận'})).not.toBeInTheDocument();
});

it('renders a creation preview with human-readable field values instead of JSON',()=>{
  render(<MemoryRouter><ol><AssistantTurn busy={false} onDecide={vi.fn()} turn={{id:'create',question:'Tạo phiếu thay chuột.',answer:'Xem lại phiếu.',status:'complete',created_at:'2026-12-05T00:00:00Z',metadata:{steps:[],sources:[],proposal:{id:'proposal',label:'Tạo phiếu',fields:{category:'hardware',title:'Thay chuột',description:'Chuột hỏng',fields:'{"device_code":"M01","location":"QA-301"}'},status:'pending'}}}}/></ol></MemoryRouter>);
  expect(screen.getByText('M01 · QA-301')).toBeInTheDocument();
  expect(document.body.textContent).not.toContain('"device_code"');
});

it('shows actual progress for multiple pending and blocked tasks without exposing the internal plan JSON',()=>{
 render(<MemoryRouter><ol><AssistantTurn busy={true} onDecide={vi.fn()} turn={{id:'progress',question:'Xử lý đủ ba phiếu.',answer:'',status:'pending',created_at:'2026-12-05T00:00:00Z',metadata:{steps:[],sources:[],plan:[{goal:'Duyệt phiếu CRM',status:'complete'},{goal:'Hỏi thêm thông tin thiết bị',status:'pending'},{goal:'Duyệt phiếu khác đơn vị',status:'blocked',reason:'Không có quyền duyệt.'}]}}}/></ol></MemoryRouter>);
 expect(screen.getByText('Tiến độ: 1/3 việc đã hoàn tất')).toBeInTheDocument();
 expect(screen.getByRole('list',{name:'Kế hoạch công việc'})).toHaveTextContent('Không có quyền duyệt.');
 expect(document.body.textContent).not.toContain('"goal"');
});

it('reconciles historical duplicate plan entries for the same action and ticket',()=>{
 const step={tool:'reply_ticket',id:'ticket',goal:'Hỏi thêm thông tin.'};
 render(<MemoryRouter><ol><AssistantTurn busy={false} onDecide={vi.fn()} turn={{id:'old-plan',question:'Hỏi lại phiếu.',answer:'Đã gửi phản hồi.',status:'complete',created_at:'2026-12-05T00:00:00Z',metadata:{steps:[],sources:[],work:{plan:[{...step,status:'pending'},{...step,status:'complete'}]}}}}/></ol></MemoryRouter>);
 expect(screen.getByText('Tiến độ: 1/1 việc đã hoàn tất')).toBeInTheDocument();
});

it('switching to Full access does not keep asking to confirm a preview captured in the previous mode or execute it on opening',()=>{
  const decide=vi.fn();
  render(<MemoryRouter><ol><AssistantTurn currentMode="autonomous" busy={false} onDecide={decide} turn={{id:'old-preview',question:'Duyệt phiếu.',answer:'Đề xuất chưa thực hiện.',status:'complete',created_at:'2026-12-05T00:00:00Z',metadata:{steps:[],sources:[],proposal:{id:'pending',tool:'transition_ticket',label:'Cập nhật phiếu',fields:{id:'ticket',to:'assigned'},status:'pending',agent_mode:'confirm',execution:'manual'}}}}/></ol></MemoryRouter>);
  expect(screen.queryByRole('button',{name:'Xác nhận'})).not.toBeInTheDocument();
  expect(screen.getByText(/Đề xuất này được tạo trước khi bật Toàn quyền/)).toBeInTheDocument();
  expect(decide).not.toHaveBeenCalled();
});

it('renders a multi-action journal as Vietnamese business text and suppresses old internal JSON',()=>{
  const actions:Proposal[]=[{id:'decline',tool:'transition_ticket',label:'Cập nhật phiếu',fields:{id:'ticket-a',to:'new'},status:'applied' as const,result:{id:'decline',ticket_id:'ticket-a',action:'transition_ticket',record:{title:'Phiếu CRM',status:'new'}}},
    {id:'reply',tool:'reply_ticket',label:'Gửi phản hồi',fields:{id:'ticket-b',message:'Bạn bổ sung phạm vi quyền cần dùng nhé.'},status:'applied' as const,result:{id:'reply',ticket_id:'ticket-b',action:'reply_ticket',record:{title:'Phiếu ERP',status:'pending_approval'}}}];
  const turn={id:'multi',question:'Xử lý các phiếu.',answer:JSON.stringify({action:'transition_ticket',record:{id:'ticket-a',ticket_version:3,requester_id:'internal-owner'}}),status:'complete' as const,created_at:'2026-12-04T12:15:00Z',metadata:{steps:[],sources:[],actions,proposal:actions[1]}};
  render(<MemoryRouter><ol><AssistantTurn turn={turn} busy={false} onDecide={vi.fn()}/></ol></MemoryRouter>);
  const result=screen.getByRole('region',{name:'Hành động Agent đã thực hiện'});
  expect(result).toHaveTextContent('Phiếu CRM');expect(result).toHaveTextContent('Phiếu ERP');
  expect(result).toHaveTextContent('Mới');expect(result).toHaveTextContent('Bạn bổ sung phạm vi quyền cần dùng nhé.');
  expect(document.body.textContent).not.toContain('ticket_version');expect(document.body.textContent).not.toContain('requester_id');
  expect(screen.queryByRole('button',{name:'Xác nhận'})).not.toBeInTheDocument();
});

it('copies the exact prompt and answer and offers editing beside the sent time',async()=>{
  const writeText=vi.fn().mockResolvedValue(undefined);
  const original=Object.getOwnPropertyDescriptor(navigator,'clipboard');
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}});
  const onEdit=vi.fn();
  const turn={id:'copy-turn',question:'Review phiếu\nchưa duyệt.',answer:'Nội dung **đã kiểm tra**.',status:'complete' as const,created_at:'2026-12-04T12:15:00Z',metadata:{steps:[],sources:[]}};
  try{
    render(<MemoryRouter><ol><AssistantTurn turn={turn} busy={false} onDecide={vi.fn()} onEdit={onEdit}/></ol></MemoryRouter>);
    expect(document.querySelector('time')).toHaveAttribute('datetime',turn.created_at);
    fireEvent.click(screen.getByRole('button',{name:'Sao chép tin nhắn'}));
    await waitFor(()=>expect(writeText).toHaveBeenCalledWith(turn.question));
    fireEvent.click(screen.getByRole('button',{name:'Sao chép câu trả lời'}));
    await waitFor(()=>expect(writeText).toHaveBeenCalledWith(turn.answer));
    fireEvent.click(screen.getByRole('button',{name:'Sửa và gửi lại tin nhắn'}));
    expect(onEdit).toHaveBeenCalledWith(turn);
  }finally{if(original)Object.defineProperty(navigator,'clipboard',original);else Reflect.deleteProperty(navigator,'clipboard');}
});

it('turns known bare and inline-code paths into links, keeps SPA navigation and opens the second app separately',()=>{
  const turn={id:'path-turn',question:'Mở màn thiết bị.',answer:'Mở `/thiet-bi/`. Hoặc vào /device-requests. Đường dẫn lạ `/etc/passwd` chỉ là văn bản.\n\n```\n/thiet-bi/\n```',status:'complete' as const,created_at:'2026-12-04T12:15:00Z',metadata:{steps:[],sources:[]}};
  render(<MemoryRouter><ol><AssistantTurn turn={turn} busy={false} onDecide={vi.fn()}/></ol></MemoryRouter>);
  const secondApp=screen.getByRole('link',{name:'Xin cấp thiết bị'});
  expect(secondApp).toHaveAttribute('href','/thiet-bi/');expect(secondApp).toHaveAttribute('target','_blank');
  expect(screen.getByRole('link',{name:'Yêu cầu cấp thiết bị'})).not.toHaveAttribute('target');
  expect(screen.queryByRole('link',{name:'/etc/passwd'})).not.toBeInTheDocument();
  expect(document.querySelector('pre a')).toBeNull();
});

it('uses a screen name instead of a raw internal URL even when the model wraps the path in bold Markdown',()=>{
  const turn={id:'label-turn',question:'Mở màn thiết bị.',answer:'[**/device-requests**]('+window.location.origin+'/device-requests)',status:'complete' as const,created_at:'2026-12-04T12:15:00Z',metadata:{steps:[],sources:[]}};
  render(<MemoryRouter><ol><AssistantTurn turn={turn} busy={false} onDecide={vi.fn()}/></ol></MemoryRouter>);
  expect(screen.getByRole('link',{name:'Yêu cầu cấp thiết bị'})).toHaveAttribute('href','/device-requests');
  expect(screen.queryByText('/device-requests')).not.toBeInTheDocument();
});

it('keeps the exact automatic action visible after it was applied, without confirmation buttons',()=>{
  render(<MemoryRouter><ol><AssistantTurn busy={false} onDecide={vi.fn()} turn={{id:'automatic-turn',question:'Gửi phản hồi.',answer:'Nội dung thao tác dự kiến.',status:'complete',created_at:'2026-12-04T00:00:00Z',metadata:{steps:[],sources:[],proposal:{id:'proposal',label:'Gửi phản hồi',fields:{id:'ticket-42',expected_version:'4',message:'Nội dung đã được gửi.'},execution:'automatic',status:'applied',result:{id:'action',ticket_id:'ticket-42',action:'reply_ticket',approval_mode:'assist'}}}}}/></ol></MemoryRouter>);
  expect(screen.getByRole('region',{name:'Hành động Agent đã thực hiện'})).toHaveTextContent('Nội dung đã được gửi.');
  expect(screen.queryByRole('button',{name:'Xác nhận'})).not.toBeInTheDocument();
  expect(screen.getByText('Agent đã tự thực hiện theo chế độ đã chọn.')).toBeInTheDocument();
});

it('reports a confirmed agent update as an update and links to the existing ticket',()=>{
  render(<MemoryRouter><ol><AssistantTurn busy={false} onDecide={vi.fn()} turn={{id:'agent-turn',question:'Bổ sung phản hồi.',answer:'Bạn xem lại phản hồi trước khi gửi.',status:'complete',created_at:'2026-12-04T00:00:00Z',metadata:{steps:[],sources:[],proposal:{id:'proposal',label:'Ghi phản hồi',fields:{id:'ticket-42',expected_version:'4',message:'Đã kiểm tra kết nối.'},status:'applied',result:{id:'action',ticket_id:'ticket-42',action:'reply_ticket'}}}}}/></ol></MemoryRouter>);
  expect(screen.getByText('Đã thực hiện thao tác được xác nhận.')).toBeInTheDocument();
  expect(screen.getByRole('link',{name:'Xem phiếu đã cập nhật'})).toHaveAttribute('href','/tickets/ticket-42');
  expect(screen.queryByText('Đã tạo phiếu.')).not.toBeInTheDocument();
});

it('device actions link to the device app and do not claim a task was created',()=>{
  render(<MemoryRouter><ol><AssistantTurn busy={false} onDecide={vi.fn()} turn={{id:'device-turn',question:'Chuẩn bị thiết bị.',answer:'Đề xuất chuẩn bị.',status:'complete',created_at:'2026-12-04T00:00:00Z',metadata:{steps:[],sources:[],proposal:{id:'proposal',label:'Chuẩn bị thiết bị',fields:{id:'device-42',expected_status:'approved',to:'preparing',note:''},status:'applied',result:{id:'action',ticket_id:null,action:'transition_device_request',resource_type:'device_request',resource_id:'device-42'}}}}}/></ol></MemoryRouter>);
  expect(screen.getByRole('link',{name:'Xem yêu cầu thiết bị'})).toHaveAttribute('href','/device-requests');
  expect(screen.queryByText('Đã tạo công việc.')).not.toBeInTheDocument();
});

it.each(['complete', 'interrupted'] as const)('keeps internal processing steps out of %s turns, including saved history', (status) => {
  render(<MemoryRouter><ol><AssistantTurn busy={false} onDecide={vi.fn()} turn={{
    id: 'saved-turn', question: 'Cách dùng DX-Desk?', answer: 'Mở trang tạo phiếu hỗ trợ.', status,
    created_at: '2026-11-30T00:00:00Z', metadata: {
      steps: ['Đang tìm bài Wiki liên quan', 'Tạo phiếu'],
      sources: [{ title: 'Hướng dẫn VPN', url: 'https://wiki.example.test/en/ho-tro/vpn' }],
    },
  }} /></ol></MemoryRouter>);
  expect(screen.queryByText('Các bước xử lý')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Các bước gọi công cụ')).not.toBeInTheDocument();
  expect(screen.queryByText('Đang tìm bài Wiki liên quan')).not.toBeInTheDocument();
  expect(screen.getByText('Mở trang tạo phiếu hỗ trợ.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Hướng dẫn VPN' })).toBeInTheDocument();
});

it('opens the created ticket through the SPA router instead of a full page reload', () => {
  render(
    <MemoryRouter initialEntries={['/tro-ly']}>
      <Routes>
        <Route path="/tro-ly" element={<ol><AssistantTurn busy={false} onDecide={vi.fn()} turn={{
          id: 'turn-1', question: 'Tạo phiếu VPN giúp tôi.', answer: 'Đã tạo phiếu.', status: 'complete',
          created_at: '2026-11-26T00:00:00Z',
          metadata: { steps: [], sources: [], proposal: {
            id: 'proposal-1', label: 'Tạo phiếu', fields: { title: 'VPN' }, status: 'applied',
            result: { id: 'act-1', ticket_id: 'ticket-99' },
          } },
        }} /></ol>} />
        <Route path="/tickets/:id" element={<p>Trang phiếu ticket-99</p>} />
      </Routes>
    </MemoryRouter>,
  );
  const link = screen.getByRole('link', { name: 'Xem phiếu vừa tạo' });
  expect(link).toHaveAttribute('href', '/tickets/ticket-99');
  fireEvent.click(link);
  expect(screen.getByText('Trang phiếu ticket-99')).toBeInTheDocument();
});
