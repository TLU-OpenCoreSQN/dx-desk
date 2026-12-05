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

import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Headers, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { AuthRequest, JwtGuard } from './auth';
import { createUserTicket,createUserDeviceRequest } from './controllers';
import { Database } from './database';
import { agentReadTools, agentWriteTools,personalReadTools,personalWriteTools, agentWriteArgs, isStaff, performAgentWrite } from './agent-tools';
import { agentMode, mayAuto } from './agent-policy';
import { compactActionResult, mergeAssistantMetadata } from './assistant-ledger';

export function ticketInputFields(raw: string | undefined): Record<string,string> {
  let fields:unknown;try{fields=JSON.parse(raw??'{}');}catch{throw new BadRequestException('Trường bổ sung phải là một đối tượng hợp lệ.');}
  if(!fields||typeof fields!=='object'||Array.isArray(fields)||Object.entries(fields).some(([,value])=>typeof value!=='string'||value.length>500||/^(?:chưa cung cấp|không rõ|unknown|n\/a)$/i.test(value.trim())))
    throw new BadRequestException('Cần thông tin thực tế từ người dùng; không điền giá trị giả cho trường bắt buộc.');
  return fields as Record<string,string>;
}

const ticketTools = ['ticket_statistics', 'similar_tickets', 'create_ticket'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const code = /^[a-z][a-z0-9-]{1,39}$/;
const limit = (body: unknown, fields: Record<string, [number, number]>) => {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== Object.keys(fields).length) {
    throw new BadRequestException('Tham số công cụ không hợp lệ.');
  }
  const args: Record<string, string> = {};
  for (const [field, [min, max]] of Object.entries(fields)) {
    const raw = (body as Record<string, unknown>)[field];
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (value.length < min || value.length > max) throw new BadRequestException('Tham số công cụ không hợp lệ.');
    args[field] = value;
  }
  return args;
};

function actionProof(owner: string, kind: string, id: string, proof: string | undefined, args: Record<string, string>, sessionId?: string, automaticMode?: string) {
  const key = process.env.ASSISTANT_ACTION_KEY;
  if (!key || key.length < 32 || !proof || !/^[0-9a-f]{64}$/.test(proof)) return false;
  const canonical = Object.fromEntries(Object.entries(args).sort(([a], [b]) => a.localeCompare(b)));
  const payload = sessionId ? [owner, kind, id, canonical, sessionId] : [owner, kind, id, canonical];
  if(automaticMode)payload.push(automaticMode);
  const expected = createHmac('sha256', key).update(JSON.stringify(payload)).digest();
  return timingSafeEqual(expected, Buffer.from(proof, 'hex'));
}

@Controller('api/assistant-tools')
@UseGuards(JwtGuard)
export class AssistantToolsController {
  constructor(private readonly db: Database) {}

  @Get()
  list(@Req() request: AuthRequest) {
    const manager = request.claims.realm_access.roles.includes('Manager');
    const canWrite = (process.env.ASSISTANT_ACTION_KEY?.length ?? 0) >= 32;
    const staffTools = isStaff(request.claims) ? [...agentReadTools,
      ...(canWrite ? agentWriteTools.filter(tool => tool !== 'assign_ticket' || manager)
        .filter(tool => tool !== 'claim_ticket' || request.claims.realm_access.roles.includes('Agent')) : [])] : [];
    const personalTools=[...personalReadTools,...(canWrite?personalWriteTools:[])];
    return { tools:[...new Set(['ticket_categories',...ticketTools.slice(0, canWrite ? 3 : 2),...(manager&&canWrite?['create_task']:[]),...staffTools,...personalTools])] };
  }

  @Post('ticket_categories')
  @HttpCode(200)
  categories(@Req() request:AuthRequest,@Body() body:unknown){
    limit(body,{});
    return this.db.asUser(request.claims,async client=>({data:(await client.query('SELECT code,name,description,requirement_fields FROM public.categories WHERE active ORDER BY code')).rows}));
  }

  @Post('ticket_statistics')
  @HttpCode(200)
  statistics(@Req() request: AuthRequest, @Body() body: unknown) {
    const { category } = limit(body, { category: [2, 40] });
    if (!code.test(category)) throw new BadRequestException('Mã danh mục không hợp lệ.');
    return this.db.asUser(request.claims, async client => (await client.query(
      `WITH periods AS (
        SELECT date_trunc('week', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh' AS start, now() AS stop
      )
      SELECT $1::text AS category, p.start AS week_start,
        count(t.id) FILTER (WHERE t.created_at >= p.start)::int AS current_week,
        count(t.id) FILTER (WHERE t.created_at < p.start AND t.created_at < p.stop - interval '7 days')::int AS previous_week
      FROM periods p CROSS JOIN public.categories c LEFT JOIN public.tickets t
        ON t.category_id=c.id AND t.created_at >= p.start - interval '7 days' AND t.created_at < p.stop
      WHERE c.code=$1 AND c.active GROUP BY p.start`, [category])).rows[0] ?? {
        category, week_start: null, current_week: 0, previous_week: 0,
      });
  }

  @Get('tasks/:id')
  task(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.db.asUser(request.claims, async client => {
      const task = (await client.query(`SELECT id,args->>'title' AS title,args->>'description' AS description,actor_type,created_at
        FROM private.assistant_actions WHERE id=$1 AND kind='create_task'`, [id])).rows[0];
      if (!task) throw new NotFoundException();
      return task;
    });
  }

  @Post('similar_tickets')
  @HttpCode(200)
  similar(@Req() request: AuthRequest, @Body() body: unknown) {
    const { query } = limit(body, { query: [2, 500] });
    return this.db.asUser(request.claims, async client => ({ data: (await client.query(
      `SELECT id,title,status FROM public.tickets
       WHERE strpos(lower(title),lower($1))>0 OR strpos(lower(description),lower($1))>0
       ORDER BY created_at DESC,id LIMIT 5`, [query])).rows }));
  }

  @Post(':kind')
  @HttpCode(200)
  write(@Req() request: AuthRequest, @Param('kind') kind: string, @Headers('idempotency-key') id: string | undefined,
    @Headers('x-dxdesk-assistant-proof') proof: string | undefined, @Body() body: unknown,
    @Headers('x-dxdesk-assistant-session') sessionId?: string,
    @Headers('x-dxdesk-assistant-mode') automaticMode?: string) {
    if(automaticMode!==undefined) {
      agentMode(automaticMode,request.claims);
      if(!isStaff(request.claims)&&!(personalWriteTools as readonly string[]).includes(kind))throw new ForbiddenException('Agent nhân viên chỉ được thao tác trên phiếu và đề nghị của chính mình.');
      if(!sessionId || !mayAuto(automaticMode,kind)) throw new ForbiddenException('Chế độ không cho phép tự thực hiện thao tác này.');
    }
    const agentAction = (agentWriteTools as readonly string[]).includes(kind);
    if (!['create_ticket','create_task','create_device_request'].includes(kind) && !agentAction) throw new BadRequestException('Công cụ không hợp lệ.');
    if (kind === 'create_task' && !request.claims.realm_access.roles.includes('Manager')) {
      throw new ForbiddenException('Chỉ quản lý tạo được công việc điều tra.');
    }
    const lengths: Record<string, [number, number]> = kind==='create_device_request'?{device_type:[1,20],quantity:[1,2],reason:[10,2000]}:{ title: [5, 150], description: [10, 2000] };
    if (kind === 'create_ticket') lengths.category = [2, 40];
    if(kind==='create_ticket'&&body&&typeof body==='object'&&Object.hasOwn(body,'fields'))lengths.fields=[2,6000];
    // Tên thiết bị cụ thể: tùy chọn, bắt buộc với loại "other" (migration 040).
    if(kind==='create_device_request'&&body&&typeof body==='object'&&Object.hasOwn(body,'device_name'))lengths.device_name=[0,120];
    const args = agentAction ? agentWriteArgs(kind,body,request.claims) : limit(body, lengths);
    if(kind==='create_device_request'&&(!['laptop','monitor','keyboard','mouse','other'].includes(args.device_type)||!/^(?:[1-9]|10)$/.test(args.quantity)))throw new BadRequestException('Chọn loại thiết bị hợp lệ và số lượng từ 1 đến 10.');
    if(kind==='create_device_request'&&args.device_type==='other'&&(args.device_name??'').length<2)throw new BadRequestException('Nhập tên thiết bị cụ thể cho loại Thiết bị khác.');
    if (!id || !UUID.test(id) || (sessionId && !UUID.test(sessionId)) || !actionProof(request.claims.sub, kind, id, proof, args, sessionId,automaticMode)) {
      throw new ForbiddenException('Cần xác nhận hành động qua trợ lý.');
    }
    return this.db.asUser(request.claims, async client => {
      let sessionTurn: {id:string;metadata:Record<string,unknown>;proposal:{id:string;status:string;expires_at:string;agent_mode?:string;execution?:string;[key:string]:unknown}} | undefined;
      if (sessionId) {
        const session=await client.query('SELECT id,agent_mode FROM private.assistant_sessions WHERE id=$1 FOR UPDATE',[sessionId]);
        if (!session.rowCount) throw new NotFoundException('Cuộc trò chuyện không tồn tại.');
        sessionTurn=(await client.query(`SELECT t.id,t.metadata,p.offer AS proposal FROM private.assistant_turns t
          CROSS JOIN LATERAL (SELECT COALESCE((SELECT value FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(t.metadata->'actions')='array' THEN t.metadata->'actions' ELSE '[]'::jsonb END)
            WHERE value->>'id'=$2 LIMIT 1),t.metadata->'proposal') AS offer) p
          WHERE session_id=$1 AND (status='complete' OR ($5::boolean AND status='pending' AND lease_until>now() AND metadata->>'phase'='executing'))
          AND p.offer->>'id'=$2 AND p.offer->>'tool'=$3
          AND p.offer->'fields'=$4::jsonb`,[sessionId,id,kind,JSON.stringify(args),Boolean(automaticMode)])).rows[0];
        const proposal=sessionTurn?.proposal;
        if(automaticMode && (session.rows[0].agent_mode!==automaticMode || proposal?.agent_mode!==automaticMode || proposal?.execution!=='automatic'))
          throw new ForbiddenException('Chế độ Agent đã thay đổi hoặc chưa cho phép thao tác tự động này.');
        if (!proposal || !['pending','applied'].includes(proposal.status) || (proposal.status==='pending' && Date.parse(proposal.expires_at)<=Date.now())) {
          throw new ConflictException('Đề xuất đã hết hạn hoặc đã được xử lý.');
        }
      }
      const insert = await client.query(`INSERT INTO private.assistant_actions(id,kind,args)
        VALUES($1,$2,$3::jsonb) ON CONFLICT(id) DO NOTHING RETURNING id`, [id, kind, JSON.stringify(args)]);
      let result: {id:string;ticket_id:string|null;[key:string]:unknown};
      if (!insert.rowCount) {
        const existing = await client.query(`SELECT id,ticket_id,result FROM private.assistant_actions
          WHERE id=$1 AND kind=$2 AND args=$3::jsonb`, [id, kind, JSON.stringify(args)]);
        if (!existing.rowCount) throw new ConflictException('Mã hành động đã được sử dụng.');
        result=existing.rows[0].result ?? {id:existing.rows[0].id,ticket_id:existing.rows[0].ticket_id};
      } else if (agentAction) {
        result={id,...await performAgentWrite(client,request.claims,kind,args)};
        if(automaticMode)result.approval_mode=automaticMode;
        await client.query('UPDATE private.assistant_actions SET ticket_id=$2,result=$3::jsonb WHERE id=$1',[id,result.ticket_id,JSON.stringify(result)]);
      } else if(kind==='create_device_request'){
        await client.query("SELECT set_config('app.assistant_action','create_device_request',true)");
        const record=await createUserDeviceRequest(client,{device_type:args.device_type,device_name:args.device_name||undefined,quantity:Number(args.quantity),reason:args.reason});
        result={id,ticket_id:null,action:kind,resource_type:'device_request',resource_id:record.id,record};
        await client.query('UPDATE private.assistant_actions SET result=$2::jsonb WHERE id=$1',[id,JSON.stringify(result)]);
      } else if (kind === 'create_task') {
        result={id,ticket_id:null};
      } else {
      const category = (await client.query(`SELECT id, requirement_fields FROM public.categories WHERE code=$1 AND active`, [args.category])).rows[0];
      if (!category) throw new BadRequestException('Danh mục công cụ không hợp lệ.');
      const fields = ticketInputFields(args.fields);
      await client.query("SELECT set_config('app.assistant_action','create_ticket',true)");
      const ticket = await createUserTicket(client, request.claims, {
        category_id: category.id, title: args.title, description: args.description, fields,
      });
      await client.query('UPDATE private.assistant_actions SET ticket_id=$2 WHERE id=$1', [id, ticket.id]);
        result={id,ticket_id:ticket.id};
      }
      if(insert.rowCount && automaticMode && !agentAction) {
        result.approval_mode=automaticMode;
        await client.query('UPDATE private.assistant_actions SET result=$2::jsonb WHERE id=$1',[id,JSON.stringify(result)]);
      }
      if (sessionTurn){
        const applied={...sessionTurn.proposal,status:'applied',result:compactActionResult(result)};
        const existing=Array.isArray(sessionTurn.metadata.actions)?sessionTurn.metadata.actions as Record<string,unknown>[]:[];
        const alias=sessionTurn.metadata.proposal as Record<string,unknown>|undefined;
        const metadata=mergeAssistantMetadata(sessionTurn.metadata,{...sessionTurn.metadata,
          actions:[...existing.filter(item=>item.id!==id),applied],...(alias?.id===id?{proposal:applied}:{})});
        await client.query('UPDATE private.assistant_turns SET metadata=$2::jsonb WHERE id=$1',[sessionTurn.id,JSON.stringify(metadata)]);
      }
      return result;
    });
  }
}
