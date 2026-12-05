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

import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {generate,applyDataset,assertDemoTarget} from './seed-synthetic.mjs';
import {scenarioHistory,scenarioSummary} from './seed-scenario.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const idFor = value => {const valueHash=hash(value);return `${valueHash.slice(0,8)}-${valueHash.slice(8,12)}-5${valueHash.slice(13,16)}-8${valueHash.slice(17,20)}-${valueHash.slice(20,32)}`;};
const hour=3600000;
const subjects = {
  vpn:['Không kết nối được VPN sau khi cập nhật client','VPN ngắt kết nối khi mở phần mềm kế toán','Không truy cập được thư mục dùng chung qua VPN'],
  account:['Không đăng nhập được tài khoản làm việc','Cần mở khóa tài khoản sau khi đổi mật khẩu','Không nhận được mã xác thực đăng nhập'],
  hardware:['Màn hình chớp liên tục khi kết nối máy tính','Chuột không nhận thao tác cuộn','Bàn phím bị kẹt phím khi nhập liệu'],
  software:['Không xuất được báo cáo PDF','Cần cài đặt bộ công cụ văn phòng','Ứng dụng quản lý dừng khi tải báo cáo'],
  access:['Xin quyền đọc kho tài liệu phòng ban','Đề nghị cấp quyền xem báo cáo CRM','Xin quyền truy cập hệ thống quản lý công việc'],
  'system-error':['Hệ thống quản lý phản hồi chậm','Không tải được tệp lên cổng nội bộ','Báo cáo tổng hợp trả về lỗi máy chủ'],
};

/** Reproducible synthetic fixtures with readable business content; never edits identities. */
export function createReviewDataset(identities,now) {
  if(!identities.users.some(user=>user.roles.includes('Agent'))) throw new Error('Review fixtures require a technician.');
  for(const employee of identities.users.filter(user=>user.roles.includes('Employee'))) {
    if(!employee.department) throw new Error('Review fixtures require verified Employee departments.');
  }
  const dataset=generate('dxdesk-review-v1',now,identities,500,{scenario:'vpn-4.2',weeks:8,users:100});
  const names=new Map(identities.users.map(user=>[user.sub,user.username || 'Nhân viên']));
  const reference=Date.parse(now);
  for(const [index,ticket] of dataset.tickets.entries()) {
    const choices=subjects[ticket.category_code];
    ticket.title=choices[index%choices.length]+` · ${ticket.category_code === 'hardware' ? 'TS-'+String(index+1).padStart(4,'0') : ['Hành chính','Kế toán','Kinh doanh','Vận hành'][index%4]}`;
    ticket.description=`${ticket.title}. Sự cố làm gián đoạn việc xử lý hồ sơ trong ca làm việc. Đã thử khởi động lại ứng dụng và đăng nhập lại nhưng chưa khắc phục được. Đề nghị bộ phận IT kiểm tra và hướng dẫn.`;
    if(!ticket.scenario_phase && !['resolved','closed','cancelled'].includes(ticket.status)) {
      ticket.created_at=new Date(reference-(index%10+1)*hour).toISOString();
      ticket.updated_at=ticket.created_at;
    }
    ticket.waiting_since=null; ticket.resolved_at=null;
    ticket.resolution_note=['resolved','closed'].includes(ticket.status) ? 'Đã kiểm tra cấu hình, khắc phục nguyên nhân và xác nhận chức năng hoạt động bình thường.' : null;
    const field = ticket.request_fields;
    if(field.client_version) {field.error_message='Kết nối đến máy chủ bị hết thời gian chờ';field.device_os='Windows 11';}
    if(field.account_name) {field.account_name=names.get(ticket.requester_id);field.issue_type='Tài khoản bị khóa sau nhiều lần đăng nhập';}
    if(field.device_code) {field.device_code='TS-'+String(index+1).padStart(4,'0');field.location='Tầng '+(index%4+1)+', khu văn phòng';}
    if(field.software_name) {field.software_name='Bộ công cụ văn phòng';field.error_message='Ứng dụng dừng khi xuất báo cáo';}
    if(field.system_name) field.system_name=ticket.category_code==='access' ? 'CRM nội bộ' : 'Cổng quản lý công việc';
    if(field.permission_level) field.permission_level='Reader - xem báo cáo của đơn vị';
    if(field.valid_until) field.valid_until=new Date(reference+90*24*hour).toISOString().slice(0,10);
    if(field.occurred_at) {field.occurred_at=ticket.created_at;field.error_message='Yêu cầu báo cáo vượt quá thời gian xử lý';}
  }
  const history=scenarioHistory(dataset.tickets,identities.system,idFor,reference);
  history.events.forEach(event=>{event.actor_name=event.actor_type==='system' ? 'Tự động hóa DX-Desk' : names.get(event.actor_id) || 'Kỹ thuật viên';});
  dataset.roster.forEach(row=>{row.display_name=names.get(row.user_id) || 'Kỹ thuật viên';});
  const employees=identities.users.filter(user=>user.roles.includes('Employee'));
  const states=['pending','pending','pending','pending','pending','pending','pending','pending','approved','approved','approved','approved','approved','approved','preparing','preparing','preparing','preparing','handed_over','handed_over','handed_over','handed_over','rejected','rejected'];
  history.device_requests=states.map((status,index)=>{
    const employee=employees[index%employees.length];
    if(!employee?.department) throw new Error('Review fixtures require verified Employee departments.');
    const hasManager=identities.users.some(user=>user.roles.includes('Manager') && user.department===employee.department);
    return {id:idFor(dataset.manifest.namespace+':review-device:'+index),requester_id:employee.sub,department:employee.department,
      device_type:['laptop','monitor','keyboard','mouse'][index%4],quantity:index%5===0 ? 2 : 1,status:hasManager ? status : 'pending',
      reason:['Cần máy tính xách tay để xử lý công việc khi đi công tác.','Cần màn hình phụ để đối chiếu số liệu và lập báo cáo.','Bàn phím hiện tại thiếu phím chức năng, cần bổ sung cho vị trí làm việc.','Cần chuột cho máy tính tại vị trí làm việc mới.'][index%4],
      created_at:new Date(reference-(index+1)*hour).toISOString()};
  });
  Object.assign(dataset,history);
  dataset.manifest={...dataset.manifest,dataset_sha256:hash(JSON.stringify({tickets:dataset.tickets,...history})),
    scenario_summary:scenarioSummary(dataset.tickets,dataset.events),event_count:dataset.events.length,
    device_request_count:dataset.device_requests.length,self_service_count:dataset.self_service.length};
  return dataset;
}

export async function applyReviewDataset(dataset,identities,databaseUrl,options) {
  assertDemoTarget(databaseUrl,options);
  const result=await applyDataset(dataset,databaseUrl,options);
  const {Client}=createRequire(new URL('../apps/api/package.json',import.meta.url))('pg');
  const client=new Client({connectionString:databaseUrl});
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.demo_history','on',true)");
    if(!(await client.query('SELECT private.importing_demo_history() AS allowed')).rows[0].allowed) throw new Error('Demo owner session required.');
    for(const device of dataset.device_requests) {
      if((await client.query('SELECT 1 FROM public.device_request_events WHERE id=$1',[idFor(device.id+':phase:0')])).rowCount) continue;
      const manager=identities.users.find(user=>user.roles.includes('Manager') && user.department===device.department && user.sub!==device.requester_id);
      const agent=identities.users.find(user=>user.roles.includes('Agent'));
      if((device.status!=='pending' && !manager) || !agent) throw new Error('Reviewed device fixtures require a manager in the same department and a technician.');
      const phases=device.status==='rejected' ? ['pending','rejected'] : ['pending','approved','preparing','handed_over'].slice(0,['pending','approved','preparing','handed_over'].indexOf(device.status)+1);
      const at=step=>new Date(Date.parse(device.created_at)+step*600000).toISOString();
      const note=device.status==='rejected' ? 'Thiết bị hiện tại còn đáp ứng công việc; đề nghị sử dụng thiết bị đang được cấp.' : 'Yêu cầu phù hợp định mức cấp thiết bị và nhu cầu công việc.';
      await client.query(`UPDATE public.device_requests SET department=$2,status=$3,updated_at=$4,
        decided_by=$5,decided_at=$6,decision_note=$7,prepared_by=$8,prepared_at=$9,handed_over_by=$10,handed_over_at=$11 WHERE id=$1`,
        [device.id,device.department,device.status,at(phases.length-1),phases.length>1?manager.sub:null,phases.length>1?at(1):null,phases.length>1?note:null,
          phases.includes('preparing')?agent.sub:null,phases.includes('preparing')?at(2):null,device.status==='handed_over'?agent.sub:null,device.status==='handed_over'?at(3):null]);
      for(const [index,status] of phases.entries()) {
        const actor=index===0 ? identities.users.find(user=>user.sub===device.requester_id) : index===1 ? manager : agent;
        await client.query(`INSERT INTO public.device_request_events(id,request_id,actor_id,actor_name,from_status,to_status,note,created_at)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO NOTHING`,
          [idFor(device.id+':phase:'+index),device.id,actor.sub,actor.username || 'Nhân viên',index?phases[index-1]:null,status,index===1?note:null,at(index)]);
      }
    }
    await client.query('COMMIT');
  } catch(error) {await client.query('ROLLBACK');throw new Error('Review device fixtures failed; no partial device history was committed ('+(error.code || 'validation')+').');}
  finally {await client.end();}
  return {...result,devices:dataset.device_requests.length};
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const args=Object.fromEntries(process.argv.slice(2).map(arg=>{const at=arg.indexOf('=');return at<0?[arg.slice(2),true]:[arg.slice(2,at),arg.slice(at+1)];}));
    if(!args.identities || !args.now) throw new Error('Use --identities=<file> --now=<UTC timestamp> [--apply --confirm-demo].');
    const identities=JSON.parse(await readFile(args.identities,'utf8'));
    const dataset=createReviewDataset(identities,args.now);
    if(args.apply) console.log(JSON.stringify(await applyReviewDataset(dataset,identities,process.env.DATABASE_URL,{apply:true,confirmDemo:args['confirm-demo']===true})));
    if(args.output) await writeFile(args.output,JSON.stringify(dataset.manifest,null,2)+'\n');
    console.log(JSON.stringify({tickets:dataset.tickets.length,devices:dataset.device_requests.length,kpi:dataset.manifest.scenario_summary,dry_run:!args.apply}));
  }catch(error){console.error(error.message);process.exitCode=1;}
}
