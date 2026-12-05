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

import {beforeEach,expect,it,vi} from 'vitest';
import {render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router-dom';
import {DeviceApprovalsView} from '../modules/devices/pages/DeviceApprovalsView';
import {ManagerApprovalsPage} from '../modules/desk/pages/ManagerApprovalsPage';
import * as api from '../services/api';
import type {DeviceRequest,UserRole} from '../types/api';
const auth=vi.hoisted(()=>({roles:['Manager'] as UserRole[]}));
vi.mock('../contexts/AuthContext',()=>({useAuth:()=>auth}));
vi.mock('../components/common/TicketQueueView',()=>({TicketQueueView:()=> <h2>Phiếu hỗ trợ chờ duyệt thử nghiệm</h2>}));
vi.mock('../services/api',async original=>({...await original<typeof api>(),getDeviceApprovals:vi.fn(),decideDeviceRequest:vi.fn()}));
const item:DeviceRequest={id:'20000000-0000-4000-8000-000000000001',requester_id:'employee',requester_name:'employee.a',department:'phong-hanh-chinh',
  device_type:'monitor',quantity:2,reason:'Cần màn hình phụ để đối chiếu báo cáo.',status:'pending',created_at:'2026-12-05T05:00:00Z'};
beforeEach(()=>{vi.clearAllMocks();auth.roles=['Manager'];vi.mocked(api.getDeviceApprovals).mockResolvedValue({data:[item],total:1,limit:25,offset:0});});
function open(page=<DeviceApprovalsView/>){return render(<MemoryRouter>{page}</MemoryRouter>);}
it('confirms one decision only, then reloads the queue',async()=>{
  const user=userEvent.setup();let finish!:(value:DeviceRequest)=>void;
  vi.mocked(api.decideDeviceRequest).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  open();await user.click(await screen.findByRole('button',{name:'Duyệt yêu cầu'}));
  await user.dblClick(screen.getByRole('button',{name:'Xác nhận quyết định'}));
  expect(api.decideDeviceRequest).toHaveBeenCalledExactlyOnceWith(item.id,'approved','');
  finish({...item,status:'approved'});
  expect(await screen.findByText('Đã duyệt yêu cầu thiết bị.')).toBeInTheDocument();
  await waitFor(()=>expect(api.getDeviceApprovals).toHaveBeenCalledTimes(2));
});
it('requires a clear rejection reason and sends it with the selected request',async()=>{
  const user=userEvent.setup();vi.mocked(api.decideDeviceRequest).mockResolvedValue({...item,status:'rejected'});
  open();await user.click(await screen.findByRole('button',{name:'Từ chối'}));
  const confirm=screen.getByRole('button',{name:'Xác nhận quyết định'});expect(confirm).toBeDisabled();
  await user.type(screen.getByRole('textbox'),'Cần đối chiếu lại định mức thiết bị.');await user.click(confirm);
  await waitFor(()=>expect(api.decideDeviceRequest).toHaveBeenCalledWith(item.id,'rejected','Cần đối chiếu lại định mức thiết bị.'));
});
it('a concurrent decision refreshes the queue without reporting success',async()=>{
  const user=userEvent.setup();vi.mocked(api.decideDeviceRequest).mockRejectedValue(new api.ApiClientError(409,'Yêu cầu vừa được cập nhật.'));
  vi.mocked(api.getDeviceApprovals).mockResolvedValueOnce({data:[item],total:1,limit:25,offset:0}).mockResolvedValue({data:[],total:0,limit:25,offset:0});
  open();await user.click(await screen.findByRole('button',{name:'Duyệt yêu cầu'}));await user.click(screen.getByRole('button',{name:'Xác nhận quyết định'}));
  expect(await screen.findByText('Không có yêu cầu thiết bị chờ duyệt.')).toBeInTheDocument();
  expect(screen.queryByText('Đã duyệt yêu cầu thiết bị.')).not.toBeInTheDocument();
});
it('denies ordinary employees before requesting any queue data',()=>{
  auth.roles=['Employee'];open();expect(screen.getByText('Chỉ quản lý được phê duyệt yêu cầu thiết bị.')).toBeInTheDocument();expect(api.getDeviceApprovals).not.toHaveBeenCalled();
});
it('uses the same All/Support/Device segmented controls for the two approval screens',async()=>{
  const user=userEvent.setup();open(<ManagerApprovalsPage/>);
  expect(screen.getByRole('button',{name:'Tất cả'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByText('Phiếu hỗ trợ chờ duyệt thử nghiệm')).toBeInTheDocument();
  expect(await screen.findByText(item.reason)).toBeInTheDocument();
  await user.click(screen.getByRole('button',{name:'Thiết bị'}));expect(screen.queryByText('Phiếu hỗ trợ chờ duyệt thử nghiệm')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button',{name:'Hỗ trợ'}));expect(screen.queryByText(item.reason)).not.toBeInTheDocument();
});
