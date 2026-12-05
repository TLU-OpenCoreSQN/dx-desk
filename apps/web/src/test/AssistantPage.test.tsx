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

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AssistantPage } from '../modules/desk/AssistantPage';
import * as api from '../modules/desk/assistantApi';
import { ApiClientError } from '../services/api';
import { clearAssistantRuns } from '../modules/desk/assistantRuntime';
const authState=vi.hoisted(()=>({roles:['Employee']}));
vi.mock('../contexts/AuthContext',()=>({useAuth:()=>authState}));

vi.mock('../modules/desk/assistantApi', () => ({
  streamAssistant: vi.fn(),
  stopAssistantTurn: vi.fn(),
  decideAssistantProposal: vi.fn(),
  listAssistantSessions: vi.fn(),
  createAssistantSession: vi.fn(),
  getAssistantSession: vi.fn(),
  renameAssistantSession: vi.fn(),
  setAssistantMode: vi.fn(),
  deleteAssistantSession: vi.fn(),
}));
const original = '10000000-0000-4000-8000-000000000001';
const created = '10000000-0000-4000-8000-000000000002';
let sessions: api.AssistantSession[];
let savedDefault:api.AgentMode|undefined;
let histories: Record<string, api.AssistantTurn[]>;
const row = (id: string, title: string): api.AssistantSession => ({
  id,
  title,
  agent_mode:'confirm',
  created_at: '2026-11-23T10:00:00Z',
  updated_at: '2026-11-23T10:00:00Z',
});
function mount(id?: string) {
  return render(
    <MemoryRouter initialEntries={[id ? '/tro-ly?chat=' + id : '/tro-ly']}>
      <AssistantPage />
    </MemoryRouter>,
  );
}
async function send(text: string) {
  const input = screen.getByLabelText('Câu hỏi hỗ trợ IT');
  fireEvent.change(input, { target: { value: text } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi câu hỏi' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Gửi câu hỏi' }));
}
function saveResponse(
  question: string,
  conversation: { session_id: string; request_id: string },
  metadata: api.AssistantTurn['metadata'],
  answer = 'Kiểm tra VPN.',
) {
  histories[conversation.session_id].push({
    id: conversation.request_id,
    question,
    answer,
    status: 'complete',
    metadata,
    created_at: '2026-11-23T10:00:00Z',
  });
}
beforeEach(() => {
  clearAssistantRuns();
  localStorage.clear();
  vi.resetAllMocks();
  authState.roles=['Employee'];
  savedDefault=undefined;
  sessions = [row(original, 'VPN cá nhân')];
  histories = { [original]: [], [created]: [] };
  vi.mocked(api.listAssistantSessions).mockImplementation(async () => ({
    data: [...sessions],
    has_more: false,
    default_agent_mode:savedDefault??'autonomous',
  }));
  vi.mocked(api.getAssistantSession).mockImplementation(async (id) => ({
    session: sessions.find((item) => item.id === id)!,
    turns: [...histories[id]],
    has_more: false,
  }));
  vi.mocked(api.createAssistantSession).mockImplementation(async (_signal,agent_mode=savedDefault??'autonomous') => {
    const session = {...row(created, 'Cuộc trò chuyện mới'),agent_mode};
    sessions.unshift(session);
    return session;
  });
  vi.mocked(api.renameAssistantSession).mockImplementation(async (id, title) => {
    const session = sessions.find((item) => item.id === id)!;
    session.title = title;
    return { ...session };
  });
  vi.mocked(api.setAssistantMode).mockImplementation(async(id,agent_mode)=>{
    savedDefault=agent_mode;
    const session=sessions.find(item=>item.id===id)!;session.agent_mode=agent_mode;return {...session};
  });
  vi.mocked(api.deleteAssistantSession).mockImplementation(async (id) => {
    sessions = sessions.filter((item) => item.id !== id);
    delete histories[id];
  });
  vi.mocked(api.streamAssistant).mockImplementation(async (question, _signal, emit, conversation) => {
    const metadata = { steps: [], sources: [] };
    saveResponse(question, conversation!, metadata);
    emit({ type: 'delta', text: 'Kiểm tra VPN.' });
    emit({ type: 'done' });
  });
  vi.mocked(api.stopAssistantTurn).mockResolvedValue({status:'stopping'});
});
afterEach(()=>{clearAssistantRuns();});

it('Employee sees personal creation mode without staff execution options',async()=>{
  mount(original);await screen.findByRole('button',{name:'VPN cá nhân'});
  fireEvent.click(screen.getByRole('button',{name:'Chế độ Agent: Luôn xác nhận'}));
  expect(screen.getByRole('radio',{name:/Toàn quyền \(phiếu của tôi\)/})).toBeInTheDocument();
  expect(screen.queryByRole('radio',{name:/Tự phản hồi\/nhận phiếu/})).not.toBeInTheDocument();
  expect(screen.queryByRole('radio',{name:/Toàn quyền \(Full access\)/})).not.toBeInTheDocument();
});

it('a new staff conversation inherits the explicitly selected full mode and does not revert to confirmation',async()=>{
  authState.roles=['Manager'];mount(original);
  await screen.findByRole('button',{name:'VPN cá nhân'});
  fireEvent.click(screen.getByRole('button',{name:'Chế độ Agent: Luôn xác nhận'}));
  fireEvent.click(screen.getByRole('radio',{name:/Toàn quyền/}));
  await screen.findByRole('button',{name:'Chế độ Agent: Toàn quyền (Full access)'});
  fireEvent.click(screen.getByRole('button',{name:'Cuộc trò chuyện mới'}));
  await waitFor(()=>expect(api.createAssistantSession).toHaveBeenCalledWith(undefined,'autonomous'));
  await screen.findByRole('heading',{name:'Cuộc trò chuyện mới'});
  expect(screen.getByRole('button',{name:'Chế độ Agent: Toàn quyền (Full access)'})).toBeInTheDocument();
});

it('Full access stays selected for the same conversation after reopening, without approving any old proposal',async()=>{
  authState.roles=['Manager'];const view=mount(original);
  await screen.findByRole('button',{name:'VPN cá nhân'});
  fireEvent.click(screen.getByRole('button',{name:'Chế độ Agent: Luôn xác nhận'}));
  fireEvent.click(screen.getByRole('radio',{name:/Toàn quyền/}));
  await waitFor(()=>expect(api.setAssistantMode).toHaveBeenCalledWith(original,'autonomous'));
  await screen.findByRole('button',{name:'Chế độ Agent: Toàn quyền (Full access)'});
  view.unmount();mount(original);
  expect(await screen.findByRole('button',{name:'Chế độ Agent: Toàn quyền (Full access)'})).toBeInTheDocument();
  expect(api.decideAssistantProposal).not.toHaveBeenCalled();
});

it('opening an older confirmation-mode chat does not reset the saved Full access preference for new conversations',async()=>{
  authState.roles=['Manager'];savedDefault='autonomous';localStorage.setItem('dxdesk:assistant:mode:current-account','confirm');
  sessions[0].agent_mode='confirm';mount(original);
  await screen.findByRole('button',{name:'Chế độ Agent: Luôn xác nhận'});
  fireEvent.click(screen.getByRole('button',{name:'Cuộc trò chuyện mới'}));
  await waitFor(()=>expect(api.createAssistantSession).toHaveBeenCalledWith(undefined,'autonomous'));
  expect(await screen.findByRole('button',{name:'Chế độ Agent: Toàn quyền (Full access)'})).toBeInTheDocument();
});

it('opens the latest conversation when returning without a chat URL',async()=>{
  histories[original]=[{id:'latest-turn',question:'Câu hỏi gần nhất.',answer:'Nội dung gần nhất.',status:'complete',created_at:sessions[0].created_at,metadata:{steps:[],sources:[]}}];
  mount();
  await waitFor(()=>expect(screen.getByText('Nội dung gần nhất.')).toBeInTheDocument());
  expect(api.createAssistantSession).not.toHaveBeenCalled();
});

it('restores a server-running chat after F5 and can explicitly stop it without resending the prompt',async()=>{
  sessions.push({...row(created,'Agent đang chạy nền'),active_turn_id:'server-run'});
  localStorage.setItem('dxdesk:assistant:last-chat:current-account',original);
  histories[created]=[{id:'server-run',question:'Review các phiếu mẫu.',answer:'Đã đọc một phần dữ liệu.',status:'pending',created_at:sessions[0].created_at,metadata:{steps:[],sources:[],phase:'responding'}}];
  vi.mocked(api.stopAssistantTurn).mockImplementation(async()=>{
    histories[created][0]={...histories[created][0],status:'interrupted'};
    return {status:'stopping'};
  });
  mount();await screen.findByText('Đã đọc một phần dữ liệu.');
  expect(screen.getByRole('heading',{name:'Review các phiếu mẫu.'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Dừng trả lời'}));
  await waitFor(()=>expect(api.stopAssistantTurn).toHaveBeenCalledWith(created,'server-run'));
  expect(await screen.findByRole('button',{name:'Tiếp tục trả lời'})).toBeInTheDocument();
  expect(api.streamAssistant).not.toHaveBeenCalled();expect(api.decideAssistantProposal).not.toHaveBeenCalled();
});

it('shows server-side execution after reopening and prevents Stop from pretending to undo a committed action',async()=>{
  histories[original]=[{id:'executing',question:'Duyệt phiếu mẫu.',answer:'Đang thực hiện thao tác đã được cho phép.',status:'pending',created_at:sessions[0].created_at,metadata:{steps:[],sources:[],phase:'executing'}}];
  mount(original);await screen.findByText('Đang thực hiện thao tác đã được cho phép.');
  expect(screen.getByText('Đang thực hiện hành động…')).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Dừng trả lời'})).not.toBeInTheDocument();
});

it('restores the last viewed conversation even when it is not first in the server list',async()=>{
  sessions.push(row(created,'Chat khác'));
  histories[created]=[{id:'remembered',question:'Đang xem chat này.',answer:'Cuộc chat đã chọn.',status:'complete',created_at:sessions[0].created_at,metadata:{steps:[],sources:[]}}];
  const first=mount(original);await screen.findByRole('button',{name:'Chat khác'});
  fireEvent.click(screen.getByRole('button',{name:'Chat khác'}));
  await screen.findByText('Cuộc chat đã chọn.');first.unmount();
  mount();expect(await screen.findByText('Cuộc chat đã chọn.')).toBeInTheDocument();
});

it('edits and resends a prompt while retaining the original message and audit history',async()=>{
  histories[original]=[{id:'old-prompt',question:'Tóm tắt phiếu.',answer:'Kết quả cũ.',status:'complete',created_at:sessions[0].created_at,metadata:{steps:[],sources:[]}}];
  mount(original);await screen.findByText('Kết quả cũ.');
  fireEvent.click(screen.getByRole('button',{name:'Sửa và gửi lại tin nhắn'}));
  expect(screen.getByLabelText('Câu hỏi hỗ trợ IT')).toHaveValue('Tóm tắt phiếu.');
  expect(screen.getByText('Sửa và gửi lại tin nhắn')).toBeInTheDocument();
  await send('Chỉ tóm tắt phiếu đang chờ duyệt.');
  await waitFor(()=>expect(api.streamAssistant).toHaveBeenCalledWith('Chỉ tóm tắt phiếu đang chờ duyệt.',expect.any(AbortSignal),expect.any(Function),{session_id:original,request_id:expect.any(String)}));
  expect(histories[original][0].question).toBe('Tóm tắt phiếu.');
  expect(screen.getByText('Kết quả cũ.')).toBeInTheDocument();
});

it('receives a server-executed automatic result after leaving the page without invoking browser confirmation',async()=>{
  authState.roles=['Agent'];sessions[0].agent_mode='assist';
  let finish:(()=>void)|undefined;let signal:AbortSignal|undefined;
  const proposal:api.Proposal={id:'background-reply',label:'Gửi phản hồi',fields:{message:'Đã nhận yêu cầu.'},status:'pending',execution:'automatic',agent_mode:'assist'};
  vi.mocked(api.streamAssistant).mockImplementation((question,current,emit,conversation)=>{
    signal=current;
    const result={id:proposal.id,ticket_id:'ticket',action:'reply_ticket',approval_mode:'assist' as const};
    const applied={...proposal,status:'applied' as const,result};
    return new Promise<void>(resolve=>{finish=()=>{saveResponse(question,conversation!,{steps:[],sources:[],proposal:applied});emit({type:'proposal',...applied});emit({type:'done'});resolve();};});
  });
  const view=mount(original);await screen.findByRole('button',{name:'VPN cá nhân'});await send('Gửi phản hồi đã yêu cầu.');
  view.unmount();expect(signal!.aborted).toBe(false);
  await act(async()=>finish!());
  mount();expect(await screen.findByText('Agent đã tự thực hiện theo chế độ đã chọn.')).toBeInTheDocument();
  expect(api.decideAssistantProposal).not.toHaveBeenCalled();
});

it('staff explicitly selects and persists a Vietnamese execution mode for this conversation',async()=>{
  authState.roles=['Agent'];mount(original);
  await screen.findByRole('button',{name:'VPN cá nhân'});
  fireEvent.click(screen.getByRole('button',{name:'Chế độ Agent: Luôn xác nhận'}));
  fireEvent.click(screen.getByRole('radio',{name:/Tự phản hồi\/nhận phiếu/}));
  await waitFor(()=>expect(api.setAssistantMode).toHaveBeenCalledWith(original,'assist'));
  expect(await screen.findByRole('button',{name:'Chế độ Agent: Tự phản hồi/nhận phiếu'})).toBeInTheDocument();
});

it('renders an automatic action executed by the server without issuing a second write from the browser',async()=>{
  authState.roles=['Agent'];sessions[0].agent_mode='assist';
  const proposal:api.Proposal={id:'automatic-reply',label:'Gửi phản hồi',fields:{message:'Nội dung đã yêu cầu.'},status:'pending',execution:'automatic',agent_mode:'assist'};
  vi.mocked(api.streamAssistant).mockImplementation(async(question,_signal,emit,conversation)=>{
    const result={id:proposal.id,ticket_id:'ticket',action:'reply_ticket',approval_mode:'assist' as const};
    const applied={...proposal,status:'applied' as const,result};
    saveResponse(question,conversation!,{steps:[],sources:[],proposal:applied});
    emit({type:'phase',phase:'executing'});emit({type:'proposal',...applied});emit({type:'done'});
  });
  mount(original);await screen.findByRole('button',{name:'VPN cá nhân'});await send('Gửi phản hồi này.');
  expect(await screen.findByText('Agent đã tự thực hiện theo chế độ đã chọn.')).toBeInTheDocument();
  expect(api.decideAssistantProposal).not.toHaveBeenCalled();
});

it('loading historical automatic proposals never executes them merely by opening the page',async()=>{
  authState.roles=['Agent'];sessions[0].agent_mode='autonomous';
  histories[original]=[{id:'old',question:'Xử lý phiếu.',answer:'Đề xuất cũ.',status:'complete',created_at:sessions[0].created_at,
    metadata:{steps:[],sources:[],proposal:{id:'old-offer',label:'Cập nhật phiếu',fields:{},execution:'automatic',agent_mode:'autonomous',status:'pending'}}}];
  mount(original);await screen.findByText('Đề xuất cũ.');expect(api.decideAssistantProposal).not.toHaveBeenCalled();
});

it('creates a conversation on the first send and keeps later messages in the same session', async () => {
  sessions=[];
  mount();
  await screen.findByText('Bạn cần hỗ trợ việc gì?');
  await send('Máy tôi dùng Windows.');
  await waitFor(() => expect(screen.getByText('Kiểm tra VPN.')).toBeInTheDocument());
  await send('Tôi cần làm gì tiếp?');
  await waitFor(() => expect(api.streamAssistant).toHaveBeenCalledTimes(2));
  expect(api.createAssistantSession).toHaveBeenCalledTimes(1);
  for (const call of vi.mocked(api.streamAssistant).mock.calls)
    expect(call[3]).toEqual({ session_id: created, request_id: expect.any(String) });
  expect(screen.getByRole('heading', { name: 'Máy tôi dùng Windows.' })).toBeInTheDocument();
});

it('loads persisted history and separates a newly created conversation', async () => {
  histories[original] = [
    {
      id: 'turn-1',
      question: 'Mật khẩu VPN của tôi bị khóa.',
      answer: 'Hãy kiểm tra tài khoản.',
      status: 'complete',
      metadata: { steps: [], sources: [] },
      created_at: '2026-11-23T10:00:00Z',
    },
  ];
  mount(original);
  expect(await screen.findByText('Hãy kiểm tra tài khoản.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cuộc trò chuyện mới' }));
  await waitFor(() => expect(screen.queryByText('Hãy kiểm tra tài khoản.')).not.toBeInTheDocument());
  await send('Wi-Fi văn phòng bị mất kết nối.');
  await waitFor(() =>
    expect(api.streamAssistant).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(AbortSignal),
      expect.any(Function),
      { session_id: created, request_id: expect.any(String) },
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: 'VPN cá nhân' }));
  expect(await screen.findByText('Hãy kiểm tra tài khoản.')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Wi-Fi văn phòng bị mất kết nối.' })).not.toBeInTheDocument();
});

it('renames a conversation and requires confirmation before deleting its history', async () => {
  mount(original);
  await screen.findByRole('button', { name: 'VPN cá nhân' });
  fireEvent.click(screen.getByRole('button', { name: 'Đổi tên VPN cá nhân' }));
  fireEvent.change(screen.getByLabelText('Tên cuộc trò chuyện'), { target: { value: 'VPN làm việc từ xa' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu tên cuộc trò chuyện' }));
  expect(await screen.findByRole('button', { name: 'VPN làm việc từ xa' })).toBeInTheDocument();
  // Lưu xong, tiêu điểm trở lại nút đổi tên thay vì rơi về đầu trang.
  await waitFor(() => expect(screen.getByRole('button', { name: 'Đổi tên VPN làm việc từ xa' })).toHaveFocus());

  fireEvent.click(screen.getByRole('button', { name: 'Đổi tên VPN làm việc từ xa' }));
  fireEvent.keyDown(screen.getByLabelText('Tên cuộc trò chuyện'), { key: 'Escape' });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Đổi tên VPN làm việc từ xa' })).toHaveFocus());

  fireEvent.click(screen.getByRole('button', { name: 'Xóa VPN làm việc từ xa' }));
  const dialog = await screen.findByRole('dialog');
  expect(api.deleteAssistantSession).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xóa cuộc trò chuyện' }));
  await waitFor(() => expect(api.deleteAssistantSession).toHaveBeenCalledWith(original));
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'VPN làm việc từ xa' })).not.toBeInTheDocument(),
  );
});

it('holds input until a new conversation and its history are ready so typed text cannot be lost', async () => {
  let finishCreate: ((session: api.AssistantSession) => void) | undefined;
  let finishHistory: ((detail: api.SessionDetail) => void) | undefined;
  vi.mocked(api.createAssistantSession).mockImplementation(() => new Promise(resolve => { finishCreate = resolve; }));
  const read = vi.mocked(api.getAssistantSession).getMockImplementation()!;
  vi.mocked(api.getAssistantSession).mockImplementation((id, ...args) => id === created
    ? new Promise(resolve => { finishHistory = resolve; }) : read(id, ...args));
  mount(original);
  const input = screen.getByLabelText('Câu hỏi hỗ trợ IT');
  await waitFor(() => expect(input).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Cuộc trò chuyện mới' }));
  expect(input).toBeDisabled();
  const next = row(created, 'Cuộc trò chuyện mới');
  await act(async () => { sessions.unshift(next); finishCreate!(next); });
  await waitFor(() => expect(finishHistory).toBeTypeOf('function'));
  expect(input).toBeDisabled();
  await act(async () => { finishHistory!({ session: next, turns: [], has_more: false }); });
  await waitFor(() => expect(input).toBeEnabled());
  fireEvent.change(input, { target: { value: 'Máy Windows 11.' } });
  expect(input).toHaveValue('Máy Windows 11.');
});

it.each([
  [true, 'Xác nhận', 'Đã thực hiện.'],
  [false, 'Hủy đề xuất', 'Đã hủy đề xuất.'],
] as const)(
  'retains explicit human approval for approve=%s in a saved conversation',
  async (approve, button, status) => {
    vi.mocked(api.streamAssistant).mockImplementation(async (question, _signal, emit, conversation) => {
      const proposal = { id: 'proposal-1', label: 'Tạo phiếu', fields: { title: 'VPN bị lỗi' } };
      const sources = [
        { title: 'Wiki VPN', url: 'https://wiki.example.test/en/ho-tro/vpn' },
        { title: 'Liên kết sai', url: 'javascript:void(0)' },
      ];
      saveResponse(question, conversation!, { steps: ['Tìm Wiki'], sources, proposal });
      emit({ type: 'step', label: 'Tìm Wiki' });
      emit({ type: 'delta', text: 'Kiểm tra VPN.' });
      emit({ type: 'sources', items: sources });
      emit({ type: 'proposal', ...proposal });
      emit({ type: 'done' });
    });
    vi.mocked(api.decideAssistantProposal).mockResolvedValue({ status: approve ? 'applied' : 'cancelled' });
    mount(original);
    await screen.findByRole('button', { name: 'VPN cá nhân' });
    await send('VPN không kết nối.');
    await waitFor(() => expect(screen.getByText('Kiểm tra VPN.')).toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Wiki VPN' })).toHaveAttribute(
      'href',
      'https://wiki.example.test/en/ho-tro/vpn',
    );
    expect(screen.queryByText('Liên kết sai')).not.toBeInTheDocument();
    expect(api.decideAssistantProposal).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: button })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: button }));
    expect(await screen.findByText(status)).toBeInTheDocument();
    expect(api.decideAssistantProposal).toHaveBeenCalledWith('proposal-1', approve, expect.any(AbortSignal));
  },
);

it.each([false, true])('#79: reloads an applied proposal after a lost response (older=%s)', async older => {
  const proposal = { id: 'proposal-retry', label: 'Tạo phiếu', fields: { title: 'VPN' }, status: 'pending' as const,
    expires_at: new Date(Date.now() + 300000).toISOString() };
  const turn: api.AssistantTurn = { id: 'offer-turn', ordinal: '1', question: 'Tạo phiếu VPN', answer: 'Đề xuất',
    status: 'complete', metadata: { steps: [], sources: [], proposal }, created_at: sessions[0].created_at };
  histories[original] = [turn];
  mount(original);
  await screen.findByRole('button', { name: 'Xác nhận' });
  const applied = { ...turn, metadata: { ...turn.metadata, proposal: { ...proposal, status: 'applied' as const, result: { id: proposal.id, ticket_id: created } } } };
  vi.mocked(api.decideAssistantProposal).mockRejectedValueOnce(new Error('Lost response'));
  if (older) {
    vi.mocked(api.getAssistantSession).mockResolvedValueOnce({ session: sessions[0], turns: [], has_more: true })
      .mockResolvedValueOnce({ session: sessions[0], turns: [applied], has_more: false });
  } else histories[original] = [applied];
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
  expect(await screen.findByRole('link', { name: 'Xem phiếu vừa tạo' })).toHaveAttribute('href', '/tickets/' + created);
  if (older) expect(api.getAssistantSession).toHaveBeenLastCalledWith(original, expect.any(AbortSignal), '2');
});

it('#79: keeps the error visible when the reloaded offer is still pending, until a retry succeeds', async () => {
  const proposal = { id: 'proposal', label: 'Tạo phiếu', fields: {}, status: 'pending' as const,
    expires_at: new Date(Date.now() + 300000).toISOString() };
  histories[original] = [{ id: 'offer', question: 'VPN', answer: 'Đề xuất', status: 'complete',
    created_at: sessions[0].created_at, metadata: { steps: [], sources: [], proposal } }];
  mount(original);
  await screen.findByRole('button', { name: 'Xác nhận' });
  vi.mocked(api.decideAssistantProposal).mockRejectedValueOnce(new ApiClientError(503, 'Dịch vụ tạm gián đoạn'))
    .mockResolvedValueOnce({ status: 'applied', result: { id: proposal.id, ticket_id: created } });
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
  await waitFor(() => expect(api.getAssistantSession).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Xác nhận' })).toBeEnabled());
  expect(screen.getByText('Dịch vụ tạm gián đoạn')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
  expect(await screen.findByRole('link', { name: 'Xem phiếu vừa tạo' })).toBeInTheDocument();
  expect(screen.queryByText('Dịch vụ tạm gián đoạn')).not.toBeInTheDocument();
});

it('#79: a 409 and failed reload keep the offer retryable', async () => {
  histories[original] = [{ id: 'offer', question: 'VPN', answer: 'Đề xuất', status: 'complete',
    created_at: sessions[0].created_at, metadata: { steps: [], sources: [], proposal: {
      id: 'proposal', label: 'Tạo phiếu', fields: {}, status: 'pending', expires_at: new Date(Date.now() + 300000).toISOString(),
    } } }];
  mount(original);
  await screen.findByRole('button', { name: 'Xác nhận' });
  vi.mocked(api.decideAssistantProposal).mockRejectedValueOnce(new ApiClientError(409, 'Conflict'));
  vi.mocked(api.getAssistantSession).mockRejectedValueOnce(new Error('Offline'));
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
  await waitFor(() => expect(api.getAssistantSession).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Xác nhận' })).toBeEnabled());
  expect(screen.queryByText('Đề xuất đã hết hạn.')).not.toBeInTheDocument();
});

it('keeps the live stream when switching conversations and shows its output only in its own chat', async () => {
  let signal: AbortSignal | undefined;
  let late: ((event: api.AssistantEvent) => void) | undefined;
  vi.mocked(api.streamAssistant).mockImplementation(async (_text, current, emit) => {
    signal = current;
    late = emit;
    await new Promise<void>((resolve) => current.addEventListener('abort', () => resolve(), { once: true }));
  });
  mount(original);
  await screen.findByRole('button', { name: 'VPN cá nhân' });
  await send('Câu hỏi đang chạy.');
  await screen.findByRole('button', { name: 'Dừng trả lời' });
  fireEvent.click(screen.getByRole('button', { name: 'Cuộc trò chuyện mới' }));
  await screen.findByText('Bạn cần hỗ trợ việc gì?');
  expect(signal?.aborted).toBe(false);
  await act(async()=>late?.({ type: 'delta', text: 'Nội dung của cuộc chat cũ' }));
  expect(screen.queryByText('Nội dung của cuộc chat cũ')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'VPN cá nhân'}));
  expect(await screen.findByText('Nội dung của cuộc chat cũ')).toBeInTheDocument();
});

it('keeps the draft when a send fails before the server saves the message', async () => {
  vi.mocked(api.streamAssistant).mockRejectedValue(new Error('Kết nối bị ngắt.'));
  mount(original);
  await screen.findByRole('button', { name: 'VPN cá nhân' });
  await send('Tin nhắn cần giữ lại.');
  await waitFor(() =>
    expect(screen.getByLabelText('Câu hỏi hỗ trợ IT')).toHaveValue('Tin nhắn cần giữ lại.'),
  );
  expect(screen.getByRole('alert')).toHaveTextContent('Kết nối bị ngắt.');
});

it('ignores an older history refresh that arrives after a newer message', async () => {
  const read = vi.mocked(api.getAssistantSession).getMockImplementation()!;
  let resolveOld: ((detail: api.SessionDetail) => void) | undefined;
  let old: api.SessionDetail | undefined;
  let reads = 0;
  vi.mocked(api.getAssistantSession).mockImplementation(async (...args) => {
    reads++;
    if (reads === 2) {
      old = { session: sessions[0], turns: [...histories[original]], has_more: false };
      return new Promise((resolve) => {
        resolveOld = resolve;
      });
    }
    return read(...args);
  });
  mount(original);
  await screen.findByRole('button', { name: 'VPN cá nhân' });
  await send('Tin đầu tiên.');
  await waitFor(() => expect(resolveOld).toBeDefined());
  await send('Tin tiếp theo.');
  await waitFor(() => expect(reads).toBe(3));
  await act(async () => resolveOld!(old!));
  expect(screen.getByRole('heading', { name: 'Tin tiếp theo.' })).toBeInTheDocument();
});

it('retries a failed pending-turn poll and unlocks sending when the next poll completes', async () => {
  const pending: api.AssistantTurn = {
    id: 'remote-turn', question: 'Một tab khác đang hỏi.', answer: '', status: 'pending',
    metadata: { steps: [], sources: [] }, created_at: '2026-11-28T10:00:00Z',
  };
  vi.mocked(api.getAssistantSession)
    .mockResolvedValueOnce({ session: sessions[0], turns: [pending], has_more: false })
    .mockRejectedValueOnce(new Error('Mạng tạm thời gián đoạn.'))
    .mockResolvedValueOnce({ session: sessions[0], turns: [{ ...pending, answer: 'Đã trả lời xong.', status: 'complete' }], has_more: false });
  vi.useFakeTimers();
  let view: ReturnType<typeof mount> | undefined;
  try {
    await act(async () => { view = mount(original); });
    fireEvent.change(screen.getByLabelText('Câu hỏi hỗ trợ IT'), { target: { value: 'Câu hỏi tiếp theo.' } });
    expect(screen.getByRole('button', { name: 'Dừng trả lời' })).toBeEnabled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
    expect(screen.getByRole('alert')).toHaveTextContent('Mạng tạm thời gián đoạn.');
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(screen.getByText('Đã trả lời xong.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gửi câu hỏi' })).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(api.getAssistantSession).toHaveBeenCalledTimes(3);
  } finally { view?.unmount(); vi.useRealTimers(); }
});

it('aborts a pending history poll and cancels retry timers after leaving the page', async () => {
  histories[original] = [{ id: 'pending', question: 'Đang chờ.', answer: '', status: 'pending', metadata: { steps: [], sources: [] }, created_at: '2026-11-28T10:00:00Z' }];
  let signal: AbortSignal | undefined;
  vi.mocked(api.getAssistantSession).mockImplementationOnce(async () => ({ session: sessions[0], turns: histories[original], has_more: false }))
    .mockImplementationOnce(async (_id, current) => {
      signal = current;
      return new Promise<api.SessionDetail>(() => {});
    });
  vi.useFakeTimers();
  let view: ReturnType<typeof mount> | undefined;
  try {
    await act(async () => { view = mount(original); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
    expect(signal).toBeDefined();
    view!.unmount();
    expect(signal!.aborted).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
    expect(api.getAssistantSession).toHaveBeenCalledTimes(2);
  } finally { view?.unmount(); vi.useRealTimers(); }
});

it('shows Thinking instead of Wiki steps or source chips while waiting and can stop the request', async () => {
  let requestSignal: AbortSignal | undefined;
  vi.mocked(api.streamAssistant).mockImplementation(async (question, signal, emit, conversation) => {
    requestSignal = signal;
    const pending: api.AssistantTurn = { id: conversation!.request_id, question, answer: '', status: 'pending',
      created_at: '2026-11-28T10:00:00Z', metadata: { steps: ['Đang tìm bài Wiki liên quan'], sources: [{ title: 'Wiki VPN', url: 'https://example.test/vpn' }] } };
    histories[original] = [pending];
    emit({ type: 'step', label: 'Đang tìm bài Wiki liên quan' });
    emit({ type: 'sources', items: pending.metadata.sources });
    await new Promise<void>((_resolve, reject) => signal.addEventListener('abort', () => {
      histories[original] = [{ ...pending, status: 'interrupted' }];
      reject(new DOMException('Stopped', 'AbortError'));
    }, { once: true }));
  });
  mount(original);
  await screen.findByRole('button', { name: 'VPN cá nhân' });
  await send('Tôi cần kiểm tra kết nối.');
  expect(await screen.findByRole('status', { name: 'Thinking' })).toBeInTheDocument();
  expect(screen.queryByText('Đang tìm bài Wiki liên quan')).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Wiki VPN' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Dừng trả lời' }));
  await waitFor(() => expect(screen.queryByRole('status', { name: 'Thinking' })).not.toBeInTheDocument());
  expect(requestSignal!.aborted).toBe(true);
  const resume=await screen.findByRole('button',{name:'Tiếp tục trả lời'});
  vi.mocked(api.streamAssistant).mockImplementation(async(question,_signal,emit,conversation)=>{
    saveResponse(question,conversation!,{steps:[],sources:[]},'Đã tiếp tục yêu cầu.');
    emit({type:'delta',text:'Đã tiếp tục yêu cầu.'});emit({type:'done'});
  });
  fireEvent.click(resume);
  await waitFor(()=>expect(screen.getByText('Đã tiếp tục yêu cầu.')).toBeInTheDocument());
  expect(api.streamAssistant).toHaveBeenLastCalledWith('Tiếp tục Tôi cần kiểm tra kết nối.',expect.any(AbortSignal),expect.any(Function),{session_id:original,request_id:expect.any(String)});
});

it('can stop during initial conversation creation without losing the prompt or starting AI', async () => {
  sessions=[];
  let creationSignal: AbortSignal | undefined;
  vi.mocked(api.createAssistantSession).mockImplementation(async signal => {
    creationSignal = signal;
    return new Promise<api.AssistantSession>((_resolve, reject) => signal!.addEventListener('abort', () => {
      reject(new DOMException('Stopped', 'AbortError'));
    }, { once: true }));
  });
  mount();
  await screen.findByText('Bạn cần hỗ trợ việc gì?');
  await send('Prompt đang chuẩn bị gửi.');
  expect(await screen.findByRole('button', { name: 'Dừng trả lời' })).toBeInTheDocument();
  expect(screen.getByText('Thinking…')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Dừng trả lời' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi câu hỏi' })).toBeEnabled());
  expect(creationSignal!.aborted).toBe(true);
  expect(api.streamAssistant).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Câu hỏi hỗ trợ IT')).toHaveValue('Prompt đang chuẩn bị gửi.');
});

it.each([401, 404])('#81: stops polling a pending turn after a permanent HTTP %s', async (status) => {
  histories[original] = [{ id: 'pending', question: 'VPN', answer: '', status: 'pending',
    created_at: sessions[0].created_at, metadata: { steps: [], sources: [] } }];
  vi.useFakeTimers();
  try {
    mount(original);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    vi.mocked(api.getAssistantSession).mockRejectedValue(new ApiClientError(status, 'Không còn truy cập được'));
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
    const calls = vi.mocked(api.getAssistantSession).mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(120000); });
    expect(api.getAssistantSession).toHaveBeenCalledTimes(calls);
    expect(screen.getByText('Không còn truy cập được')).toBeInTheDocument();
  } finally { vi.useRealTimers(); }
});
